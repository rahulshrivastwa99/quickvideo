// @ts-check
// The page where the customer pays, and the address where Razorpay sends its news.
import { z } from 'zod';
import { config } from '../config.js';
import { one } from '../db.js';
import { ApiError, Id, parse } from '../errors.js';
import { checkPageLink, onWebhook, settle } from '../payments.js';
import { checkoutJs, checkoutSigned, isTest, keys, webhookSigned } from '../providers/razorpay.js';

const WORDS = {
  en: {
    credits: (n) => (n === 1 ? '1 credit' : `${n} credits`),
    pay: 'Pay',
    safe: 'Safe payment by Razorpay. UPI, card or bank.',
    test: 'Test payment. No real money moves.',
    wait: 'Checking your payment...',
    done: 'Payment done!',
    doneSub: 'Your credits are in the app.',
    later: 'Your bank is still checking.',
    laterSub: 'Please do not pay again. Your credits come by themselves.',
    fail: 'The payment did not work. You can try again.',
    back: 'Back to the app',
    old: 'This page is too old. Please press Buy in the app again.',
  },
  hi: {
    credits: (n) => `${n} क्रेडिट`,
    pay: 'पैसे दें',
    safe: 'Razorpay से सुरक्षित पेमेंट। UPI, कार्ड या बैंक से।',
    test: 'टेस्ट पेमेंट। असली पैसे नहीं कटेंगे।',
    wait: 'पेमेंट देख रहे हैं...',
    done: 'पेमेंट हो गया!',
    doneSub: 'आपके क्रेडिट ऐप में आ गए हैं।',
    later: 'बैंक अभी जाँच रहा है।',
    laterSub: 'दोबारा पेमेंट न करें। क्रेडिट अपने आप आ जाएँगे।',
    fail: 'पेमेंट नहीं हुआ। आप फिर से कोशिश कर सकते हैं।',
    back: 'ऐप पर वापस जाएँ',
    old: 'यह पेज पुराना हो गया। ऐप में फिर से खरीदें दबाएँ।',
  },
};
const safe = (s) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${/** @type {number} */ (c.codePointAt(0))};`);

const CSS = `*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;justify-content:center;align-items:center;
background:#fff;color:#17120d;font:500 18px/1.5 system-ui,sans-serif;padding:24px;text-align:center}main{width:100%;max-width:420px}
.card{background:#ffc21a;border-radius:28px;padding:28px 20px;margin-bottom:20px}.card b{display:block;font-size:40px;line-height:1.2;font-weight:800}
h1{font-size:28px;line-height:1.25;margin:0 0 6px}p{margin:0 0 16px;color:#665e54}.test{background:#fff6dc;color:#17120d;border-radius:14px;padding:10px}
button,.go{display:block;width:100%;min-height:62px;border:0;border-radius:18px;background:#17120d;color:#fff;font:800 22px/62px system-ui,sans-serif;text-decoration:none;cursor:pointer}
button:disabled{opacity:.5}:focus-visible{outline:4px solid #c42318;outline-offset:3px}.bad{color:#c42318;font-weight:700}[hidden]{display:none!important}`;

const PAGE_JS = `(() => {
  const d = JSON.parse(document.getElementById('d').textContent);
  const $ = (id) => document.getElementById(id);
  const show = (id) => { for (const x of ['ask', 'wait', 'done', 'later']) $(x).hidden = x !== id; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const back = () => { location.href = d.back; setTimeout(() => window.close(), 400); };
  let running = false;
  async function look(body) {
    if (running) return;
    running = true;
    show('wait');
    for (let i = 0; i < 12; i++) {
      try {
        const r = await fetch(d.done, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json();
        if (r.ok && j.status !== 'open') { show('done'); setTimeout(back, 1200); running = false; return; }
      } catch {}
      await sleep(i < 4 ? 1500 : 3000);
    }
    running = false;
    show('later');
  }
  $('pay').onclick = () => {
    $('bad').hidden = true;
    if (!window.Razorpay) { $('bad').hidden = false; return; }
    const r = new window.Razorpay({
      key: d.key, order_id: d.order, amount: d.amount, currency: 'INR', name: 'Quick Video', description: d.what,
      prefill: { contact: d.phone }, theme: { color: '#17120D' }, modal: { confirm_close: true },
      handler: (x) => look(x),
    });
    r.on('payment.failed', () => { $('bad').hidden = false; });
    r.open();
  };
  $('pay').disabled = false;
})();`;

/** @param {import('fastify').FastifyInstance} app */
export async function payRoutes(app) {
  const page = (reply, body) =>
    reply
      .type('text/html; charset=utf-8')
      .headers({
        'cache-control': 'no-store',
        // Bank windows open from this page, and Razorpay needs to know which site it is on.
        'cross-origin-opener-policy': 'same-origin-allow-popups',
        'referrer-policy': 'strict-origin-when-cross-origin',
        'x-frame-options': 'DENY',
        'content-security-policy': [
          "default-src 'none'",
          "script-src 'self' https://checkout.razorpay.com",
          "style-src 'unsafe-inline'",
          'frame-src https://*.razorpay.com',
          "connect-src 'self' https://*.razorpay.com",
          "img-src 'self' data: https://*.razorpay.com",
          "base-uri 'none'",
          "form-action 'self' https:",
          "frame-ancestors 'none'",
        ].join('; '),
      })
      .send(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Quick Video</title><style>${CSS}</style></head><body><main>${body}</main></body></html>`,
      );
  const allowed = (req) => {
    const { id } = parse(Id, req.params);
    const { until, key } = parse(
      z.object({ until: z.string().max(20), key: z.string().max(100) }),
      req.query,
    );
    checkPageLink(id, until, key);
    return id;
  };

  app.get('/pay/page.js', (_req, reply) =>
    reply.type('text/javascript; charset=utf-8').header('cache-control', 'no-cache').send(PAGE_JS),
  );
  app.get('/pay/:id', async (req, reply) => {
    let p;
    try {
      p = await one(
        `select p.*, u.phone, u.lang, (select name_hi from packs k where k.id = p.pack_id) as name_hi
         from payments p join users u on u.id = p.user_id where p.id = $1 and p.order_id is not null`,
        [allowed(req)],
      );
    } catch {
      // shown below
    }
    if (!p) return page(reply.code(403), `<h1>${WORDS.en.old}</h1><p>${WORDS.hi.old}</p>`);
    const w = WORDS[p.lang === 'hi' ? 'hi' : 'en'];
    const rupees = `₹${(p.amount / 100).toLocaleString('en-IN')}`;
    const back = `${config.APP_SCHEME}://credits`;
    const data = JSON.stringify({
      key: keys.id,
      order: p.order_id,
      amount: p.amount,
      what: `${p.credits} credits`,
      phone: p.phone,
      back,
      done: req.url.replace('?', '/done?'),
    }).replace(/</g, '\\u003c');
    const open = ['open', 'closed'].includes(p.status);
    const go = `<a class="go" href="${safe(back)}">${w.back}</a>`;
    return page(
      reply,
      `${isTest ? `<p class="test">${w.test}</p>` : ''}
<section id="ask"${open ? '' : ' hidden'}><div class="card">${safe(p.lang === 'hi' ? p.name_hi || p.pack_name : p.pack_name)}<b>${w.credits(p.credits)}</b></div>
<p class="bad" id="bad" role="alert" hidden>${w.fail}</p><button id="pay" disabled>${w.pay} ${rupees}</button><p style="margin-top:14px">${w.safe}</p></section>
<section id="wait" role="status" hidden><h1>${w.wait}</h1></section>
<section id="done" role="status"${open ? ' hidden' : ''}><h1>${w.done}</h1><p>${w.doneSub}</p>${go}</section>
<section id="later" role="status" hidden><h1>${w.later}</h1><p>${w.laterSub}</p>${go}</section>
<script id="d" type="application/json">${data}</script><script src="${checkoutJs}"></script><script src="/pay/page.js"></script>`,
    );
  });
  app.post('/pay/:id/done', async (req) => {
    const id = allowed(req);
    const b = parse(
      z.object({
        razorpay_payment_id: z.string().max(60),
        razorpay_signature: z.string().max(200),
      }),
      req.body,
    );
    const p = await one('select * from payments where id = $1', [id]);
    // The order number comes from our own records, so a receipt for another order never fits.
    if (!p?.order_id || !checkoutSigned(p.order_id, b.razorpay_payment_id, b.razorpay_signature))
      throw new ApiError(400, 'wrong_signature');
    const now = await settle(id).catch(() => {
      throw new ApiError(503, 'pay_down');
    });
    return { status: now.status === 'closed' ? 'open' : now.status };
  });

  await app.register(async (w) => {
    // The signature covers the exact bytes, so this one address keeps the body unread.
    w.removeAllContentTypeParsers();
    w.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));
    w.post('/v1/payments/webhook', { config: { rateLimit: false } }, async (req) => {
      const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!webhookSigned(raw, req.headers['x-razorpay-signature']))
        throw new ApiError(400, 'wrong_signature');
      // When this fails, Razorpay gets an error and sends the same news again.
      await onWebhook(JSON.parse(raw.toString('utf8')));
      return { ok: true };
    });
  });
}
