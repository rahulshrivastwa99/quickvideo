// @ts-check
// A small copy of Razorpay for trying payments without an account. Used only with PAYMENTS_PROVIDER=mock,
// which production refuses. It answers like the real one, so the rest of the server cannot tell.
import { createHmac, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { ApiError, parse } from '../errors.js';
import { keys } from '../providers/razorpay.js';
import { redis } from '../redis.js';

const newId = (kind) => `${kind}_${randomBytes(7).toString('hex')}`;
const now = () => Math.floor(Date.now() / 1000);
const DAY = 7 * 86400;
const save = (x) => redis.set(`standin:${x.id}`, JSON.stringify(x), 'EX', DAY);
const load = async (id) => JSON.parse((await redis.get(`standin:${id}`)) || 'null');
const sign = (secret, data) => createHmac('sha256', secret).update(data).digest('hex');
const listOf = async (order) =>
  Promise.all((await redis.lrange(`standin:${order}:list`, 0, -1)).map(load));

async function tell(event, payload) {
  const body = JSON.stringify({ entity: 'event', event, payload, created_at: now() });
  await fetch(`http://127.0.0.1:${config.API_PORT}/v1/payments/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature': sign(keys.webhook, body),
      'x-razorpay-event-id': newId('evt'),
    },
    body,
    signal: AbortSignal.timeout(15000),
  }).catch((err) => console.error('stand-in webhook:', err.message));
}

const CHECKOUT = `window.Razorpay = class {
  constructor(o) { this.o = o; this.on = (n, f) => { this.failed = f; }; }
  open() {
    const o = this.o, box = document.createElement('div');
    box.setAttribute('role', 'dialog');
    box.style.cssText = 'position:fixed;inset:0;background:rgba(23,18,13,.6);display:flex;align-items:flex-end;justify-content:center;z-index:9';
    box.innerHTML = '<div style="background:#fff;width:100%;max-width:460px;border-radius:24px 24px 0 0;padding:22px;display:grid;gap:12px"><h1>Pretend bank</h1><p style="margin:0">This stands in for Razorpay on test builds.</p>'
      + '<button data-r="captured">Pay ₹' + (o.amount / 100).toLocaleString('en-IN') + '</button><button data-r="authorized" style="background:#665e54">Bank answers late</button><button data-r="failed" style="background:#c42318">Payment fails</button></div>';
    document.body.append(box);
    box.onclick = async (e) => {
      if (e.target === box) return box.remove();
      const result = e.target.dataset.r;
      if (!result) return;
      const r = await fetch('/standin-razorpay/pay', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ order_id: o.order_id, result }) });
      const j = await r.json();
      box.remove();
      if (j.razorpay_signature) o.handler(j); else if (this.failed) this.failed(j);
    };
  }
};`;

/** @param {import('fastify').FastifyInstance} app */
export async function standin(app) {
  app.get('/standin-razorpay/checkout.js', (_req, reply) =>
    reply.type('text/javascript; charset=utf-8').send(CHECKOUT),
  );
  app.post('/standin-razorpay/pay', async (req) => {
    const b = parse(
      z.object({
        order_id: z.string(),
        result: z.enum(['captured', 'authorized', 'failed']),
        amount: z.number().int().optional(),
        quiet: z.boolean().default(false),
      }),
      req.body,
    );
    const order = await load(b.order_id);
    if (!order) throw new ApiError(404, 'not_found');
    const p = {
      id: newId('pay'),
      entity: 'payment',
      order_id: order.id,
      amount: b.amount ?? order.amount,
      currency: 'INR',
      status: b.result,
      method: 'upi',
      amount_refunded: 0,
      created_at: now(),
    };
    await save(p);
    await redis.rpush(`standin:${order.id}:list`, p.id);
    const kind = `payment.${b.result}`;
    if (!b.quiet) await tell(kind, { payment: { entity: p } });
    return b.result === 'failed'
      ? { error: { code: 'BAD_REQUEST_ERROR', description: 'Payment failed' } }
      : {
          razorpay_payment_id: p.id,
          razorpay_order_id: order.id,
          razorpay_signature: sign(keys.secret, `${order.id}|${p.id}`),
        };
  });

  app.register(
    async (v1) => {
      const no = (reply, status, description) =>
        reply.code(status).send({ error: { code: 'BAD_REQUEST_ERROR', description } });
      const body = (req) => /** @type {any} */ (req.body);
      const id = (req) => /** @type {any} */ (req.params).id;
      v1.addHook('onRequest', async (req, reply) => {
        const want = `Basic ${Buffer.from(`${keys.id}:${keys.secret}`).toString('base64')}`;
        if (req.headers.authorization !== want) return no(reply, 401, 'Authentication failed');
        if (await redis.get('standin:down')) return no(reply, 503, 'Down on purpose');
      });
      v1.post('/orders', async (req) => {
        const o = { id: newId('order'), entity: 'order', status: 'created', ...body(req) };
        await save(o);
        return o;
      });
      v1.get('/orders/:id/payments', async (req) => {
        const items = await listOf(id(req));
        return { entity: 'collection', count: items.length, items };
      });
      v1.post('/payments/:id/capture', async (req, reply) => {
        const p = await load(id(req));
        if (p?.status !== 'authorized') return no(reply, 400, 'This payment was already captured');
        if (p.amount !== body(req).amount) return no(reply, 400, 'Capture amount must be equal');
        await save({ ...p, status: 'captured' });
        return { ...p, status: 'captured' };
      });
      v1.post('/payments/:id/refund', async (req, reply) => {
        const key = String(req.headers['x-refund-idempotency'] || '');
        if (!/^[\w-]{10,}$/.test(key)) return no(reply, 400, 'Bad idempotency key');
        const old = await redis.get(`standin:key:${key}`);
        if (old) return load(old);
        if (await redis.get('standin:refuse')) return no(reply, 400, 'Not enough balance');
        const p = await load(id(req));
        const { amount } = body(req);
        if (!p || p.amount_refunded + amount > p.amount)
          return no(reply, 400, 'The payment has been fully refunded already');
        const status = (await redis.get('standin:slow')) ? 'pending' : 'processed';
        const r = { id: newId('rfnd'), entity: 'refund', payment_id: p.id, amount, status };
        const total = p.amount_refunded + amount;
        await save(r);
        await save({
          ...p,
          amount_refunded: total,
          status: total === p.amount ? 'refunded' : p.status,
        });
        await redis.set(`standin:key:${key}`, r.id, 'EX', DAY);
        await redis.incr('standin:refunds');
        return r;
      });
      v1.get('/refunds/:id', async (req) => load(id(req)));
    },
    { prefix: '/standin-razorpay/v1' },
  );
}
