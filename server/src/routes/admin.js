// @ts-check
// Super admin API: customers, what each may do, pricing, failures and settings.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { config } from '../config.js';
import { moveCredits } from '../credits.js';
import { one, q, tx } from '../db.js';
import { ApiError, Id, parse } from '../errors.js';
import { Features, Sales, Signup, getSettings } from '../features.js';
import { buying, refundPlan, settle, startRefund } from '../payments.js';
import { isTest } from '../providers/razorpay.js';
import { queues } from '../queue.js';
import { renderReel } from '../reels.js';
import { limit } from '../redis.js';
import { storage } from '../storage.js';
import { Phone } from './app.js';

const COOKIE = 'qv_admin';
const HOURS = 8;
const key = new TextEncoder().encode(config.ADMIN_SESSION_SECRET);
const mac = (s) => createHmac('sha256', config.ADMIN_SESSION_SECRET).update(s).digest();
// Changing the email or password in the settings ends every old admin session.
const stamp = createHash('sha256')
  .update(mac(`${config.ADMIN_EMAIL}\n${config.ADMIN_PASSWORD}`))
  .digest('base64url')
  .slice(0, 16);
const same = (a, b) => timingSafeEqual(mac(a), mac(b));

const cookie = (value, age) =>
  `${COOKIE}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${config.isProd ? '; Secure' : ''}`;

async function humanCheck(token, ip) {
  if (!config.TURNSTILE_SECRET_KEY) return;
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({
      secret: config.TURNSTILE_SECRET_KEY,
      response: token || '',
      remoteip: ip,
    }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  const j = await r?.json().catch(() => null);
  if (!j?.success) throw new ApiError(403, 'human_check');
}
/** Browsers say where a request comes from. Changes are accepted only from our own panel. */
function ownSite(req) {
  if (req.method === 'GET') return;
  const o = req.headers.origin;
  if (o && !config.corsOrigins.includes(o) && o !== new URL(config.API_PUBLIC_URL).origin)
    throw new ApiError(403, 'wrong_site');
}
const audit = (c, action, target = '', detail = {}) =>
  c.q('insert into audit_log (actor, action, target, detail) values ($1,$2,$3,$4)', [
    config.ADMIN_EMAIL,
    action,
    target,
    detail,
  ]);

const Pack = z.object({
  nameHi: z.string().trim().min(1).max(40),
  nameEn: z.string().trim().min(1).max(40),
  credits: z.number().int().min(1).max(10000),
  priceInr: z.number().int().min(1).max(1000000),
  active: z.boolean(),
  position: z.number().int().min(0).max(1000),
});
const showPack = (p) => ({
  id: p.id,
  nameHi: p.name_hi,
  nameEn: p.name_en,
  credits: p.credits,
  priceInr: p.price_inr,
  active: p.active,
  position: p.position,
});
const PAGE = 25;

/** @param {import('fastify').FastifyInstance} app */
export async function adminRoutes(app) {
  app.addHook('onRequest', async (req, reply) => {
    ownSite(req);
    reply.header('cache-control', 'no-store');
  });

  app.post('/admin/api/login', async (req, reply) => {
    const b = parse(
      z.object({
        email: z.string().max(200),
        password: z.string().max(200),
        human: z.string().max(3000).optional(),
      }),
      req.body,
    );
    await limit(`admin-ip:${req.ip}`, 8, 900);
    await limit('admin-all', 60, 900);
    await humanCheck(b.human, req.ip);
    const okEmail = same(b.email.trim().toLowerCase(), config.ADMIN_EMAIL.toLowerCase());
    const okPassword = same(b.password, config.ADMIN_PASSWORD);
    if (!okEmail || !okPassword) {
      await q(
        "insert into audit_log (actor, action, target) values ('unknown','login_failed',$1)",
        [req.ip],
      );
      throw new ApiError(401, 'wrong_login');
    }
    const token = await new SignJWT({ stamp })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('admin')
      .setIssuedAt()
      .setExpirationTime(`${HOURS}h`)
      .sign(key);
    await audit({ q }, 'login', req.ip);
    reply.header('set-cookie', cookie(token, HOURS * 3600));
    return { email: config.ADMIN_EMAIL };
  });
  app.post('/admin/api/logout', async (_req, reply) => {
    reply.header('set-cookie', cookie('', 0));
    return { ok: true };
  });

  app.register(async (a) => {
    a.addHook('preHandler', async (req) => {
      const token = new RegExp(`(?:^|; )${COOKIE}=([^;]+)`).exec(req.headers.cookie || '')?.[1];
      try {
        const { payload } = await jwtVerify(token || '', key, {
          audience: 'admin',
          algorithms: ['HS256'],
        });
        if (payload.stamp === stamp) return;
      } catch {
        // handled below
      }
      throw new ApiError(401, 'signed_out');
    });

    a.get('/admin/api/me', async () => ({ email: config.ADMIN_EMAIL }));

    a.get('/admin/api/overview', async () => {
      const [n, days, render, wait] = await Promise.all([
        one(`select (select count(*)::int from users) as customers,
             (select count(*)::int from users where created_at > now() - interval '7 days') as "newCustomers",
             (select count(*)::int from reels where status = 'ready' and finished_at > now() - interval '1 day') as "readyToday",
             (select count(*)::int from reels where status = 'ready' and finished_at > now() - interval '7 days') as "readyWeek",
             (select count(*)::int from reels where status = 'failed' and updated_at > now() - interval '7 days') as "failedWeek",
             (select coalesce(sum(amount - refund_amount),0)::int / 100 from payments where payment_id is not null and not test and paid_at > now() - interval '30 days') as "salesMonth"`),
        q(`select to_char(d, 'YYYY-MM-DD') as day, (select count(*)::int from reels where finished_at >= d and finished_at < d + interval '1 day') as reels
           from generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d order by d`),
        one(
          "select coalesce(round(avg(ms) / 1000.0),0)::int as s from job_runs where step = 'render' and ok and created_at > now() - interval '7 days'",
        ),
        Promise.all([
          queues.analyse.getJobCounts('waiting', 'active'),
          queues.render.getJobCounts('waiting', 'active'),
        ]).catch(() => null),
      ]);
      return {
        ...n,
        days,
        renderSeconds: render.s,
        queue: wait && {
          waiting: wait[0].waiting + wait[1].waiting,
          working: wait[0].active + wait[1].active,
        },
        services: {
          sms: config.SMS_PROVIDER,
          speech: config.STT_PROVIDER,
          ai: config.LLM_PROVIDER,
          files: config.STORAGE_PROVIDER,
          payments: config.PAYMENTS_PROVIDER,
          push: config.PUSH_PROVIDER,
        },
      };
    });

    a.get('/admin/api/customers', async (req) => {
      const f = parse(
        z.object({
          q: z.string().trim().max(60).default(''),
          status: z.enum(['', 'active', 'suspended']).default(''),
          page: z.coerce.number().int().min(1).max(10000).default(1),
        }),
        req.query,
      );
      const like = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`;
      const rows = await q(
        `select u.id, u.phone, u.status, u.credits, u.created_at as "createdAt", u.last_seen_at as "lastSeenAt",
           u.features <> '{}' as custom,
           (select name from shops s where s.user_id = u.id and s.deleted_at is null order by created_at limit 1) as shop,
           (select count(*)::int from reels r where r.user_id = u.id and r.renders > 0) as reels,
           count(*) over()::int as total
         from users u
         where ($1 = '%%' or u.phone like $1 or exists (select 1 from shops s where s.user_id = u.id and s.name ilike $1))
           and ($2 = '' or u.status = $2)
         order by u.created_at desc, u.id limit ${PAGE} offset $3`,
        [like, f.status, (f.page - 1) * PAGE],
      );
      return {
        total: rows[0]?.total ?? 0,
        pageSize: PAGE,
        customers: rows.map(({ total: _t, ...r }) => r),
      };
    });
    a.post('/admin/api/customers', async (req) => {
      const { phone } = parse(z.object({ phone: Phone }), req.body);
      return tx(async (c) => {
        const u = await c.one(
          'insert into users (phone) values ($1) on conflict (phone) do nothing returning id',
          [phone],
        );
        if (!u) throw new ApiError(409, 'already_there');
        await audit(c, 'customer_added', u.id);
        return u;
      });
    });
    const customer = async (req) => {
      const u = await one('select * from users where id = $1', [parse(Id, req.params).id]);
      if (!u) throw new ApiError(404, 'not_found');
      return u;
    };
    a.get('/admin/api/customers/:id', async (req) => {
      const u = await customer(req);
      const [shops, reels, credits, settings] = await Promise.all([
        q('select id, name, place, whatsapp from shops where user_id = $1 and deleted_at is null', [
          u.id,
        ]),
        q(
          `select id, status, template, error_code as "errorCode", renders, created_at as "createdAt", fields->>'product' as product
           from reels where user_id = $1 and deleted_at is null order by created_at desc limit 20`,
          [u.id],
        ),
        q(
          'select id::int, amount, reason, note, created_at as "createdAt" from credit_entries where user_id = $1 order by id desc limit 30',
          [u.id],
        ),
        getSettings(),
      ]);
      return {
        id: u.id,
        phone: u.phone,
        status: u.status,
        credits: u.credits,
        note: u.note,
        lang: u.lang,
        createdAt: u.created_at,
        lastSeenAt: u.last_seen_at,
        custom: u.features,
        defaults: settings.features,
        shops,
        reels,
        entries: credits,
      };
    });
    a.patch('/admin/api/customers/:id', async (req) => {
      const u = await customer(req);
      const b = parse(
        z.strictObject({
          status: z.enum(['active', 'suspended']).optional(),
          note: z.string().max(500).optional(),
          features: Features.partial().optional(),
        }),
        req.body,
      );
      await tx(async (c) => {
        await c.q(
          'update users set status = coalesce($2, status), note = coalesce($3, note), features = coalesce($4, features) where id = $1',
          [u.id, b.status ?? null, b.note ?? null, b.features ?? null],
        );
        if (b.status === 'suspended')
          await c.q(
            'update sessions set revoked_at = now() where user_id = $1 and revoked_at is null',
            [u.id],
          );
        await audit(c, 'customer_changed', u.id, b);
      });
      return { ok: true };
    });
    a.post('/admin/api/customers/:id/credits', async (req) => {
      const u = await customer(req);
      const b = parse(
        z.object({
          amount: z
            .number()
            .int()
            .min(-1000)
            .max(1000)
            .refine((n) => n !== 0),
          note: z.string().trim().max(200).default(''),
          key: z.string().regex(/^[\w-]{8,64}$/),
        }),
        req.body,
      );
      return tx(async (c) => {
        const done = await moveCredits(c, u.id, b.amount, 'admin', b.key, b.note);
        if (done) await audit(c, 'credits', u.id, { amount: b.amount, note: b.note });
        return c.one('select credits from users where id = $1', [u.id]);
      });
    });

    a.get('/admin/api/packs', async () => ({
      packs: (await q('select * from packs order by position, credits')).map(showPack),
    }));
    a.post('/admin/api/packs', async (req) => {
      const b = parse(Pack, req.body);
      return tx(async (c) => {
        const p = await c.one(
          'insert into packs (name_hi, name_en, credits, price_inr, active, position) values ($1,$2,$3,$4,$5,$6) returning *',
          [b.nameHi, b.nameEn, b.credits, b.priceInr, b.active, b.position],
        );
        await audit(c, 'pack_added', p.id, b);
        return showPack(p);
      });
    });
    a.put('/admin/api/packs/:id', async (req) => {
      const { id } = parse(Id, req.params);
      const b = parse(Pack, req.body);
      return tx(async (c) => {
        const p = await c.one(
          'update packs set name_hi=$2, name_en=$3, credits=$4, price_inr=$5, active=$6, position=$7 where id=$1 returning *',
          [id, b.nameHi, b.nameEn, b.credits, b.priceInr, b.active, b.position],
        );
        if (!p) throw new ApiError(404, 'not_found');
        await audit(c, 'pack_changed', id, b);
        return showPack(p);
      });
    });

    a.get('/admin/api/payments', async (req) => {
      const f = parse(
        z.object({
          status: z.enum(['', 'paid', 'refunded', 'open', 'problem']).default(''),
          q: z.string().trim().max(60).default(''),
          user: z.union([z.literal(''), z.uuid()]).default(''),
          page: z.coerce.number().int().min(1).max(10000).default(1),
        }),
        req.query,
      );
      const like = `%${f.q.replace(/[\\%_]/g, '\\$&')}%`;
      const [rows, sums] = await Promise.all([
        q(
          `select p.*, u.phone, u.credits as left, (select name from shops s where s.user_id = p.user_id and s.deleted_at is null order by created_at limit 1) as shop,
             count(*) over()::int as total
           from payments p left join users u on u.id = p.user_id
           where ($1 = '' or ($1 = 'paid' and p.status = 'paid') or ($1 = 'refunded' and p.status in ('refunding','refunded'))
               or ($1 = 'open' and p.status in ('open','closed')) or ($1 = 'problem' and (p.problem <> '' or p.dispute not in ('','won'))))
             and ($1 in ('open','problem') or p.payment_id is not null)
             and ($2 = '%%' or u.phone like $2 or p.payment_id ilike $2 or p.order_id ilike $2)
             and ($3 = '' or p.user_id::text = $3)
           order by p.created_at desc, p.id limit ${PAGE} offset $4`,
          [f.status, like, f.user, (f.page - 1) * PAGE],
        ),
        one(
          `select coalesce(sum(amount) filter (where paid_at > now() - interval '30 days'),0)::int / 100 as sold,
               coalesce(sum(refund_amount) filter (where refunded_at > now() - interval '30 days' or status = 'refunding'),0)::int / 100 as returned,
               coalesce(sum(credits) filter (where paid_at > now() - interval '30 days'),0)::int as credits,
               count(*) filter (where problem <> '' or dispute not in ('','won'))::int as problems
             from payments where test = $1`,
          [isTest],
        ),
      ]);
      return {
        mode: await buying(),
        sums,
        total: rows[0]?.total ?? 0,
        pageSize: PAGE,
        payments: rows.map((p) => ({
          id: p.id,
          userId: p.user_id,
          phone: p.phone,
          shop: p.shop,
          pack: p.pack_name,
          credits: p.credits,
          amount: p.amount,
          status: p.status,
          test: p.test,
          method: p.method,
          number: p.payment_id,
          orderId: p.order_id,
          problem: p.problem,
          dispute: p.dispute,
          refundAmount: p.refund_amount,
          refundCredits: p.refund_credits,
          refundBy: p.refund_by,
          refundNote: p.refund_note,
          createdAt: p.created_at,
          paidAt: p.paid_at,
          plan: p.status === 'paid' && p.test === isTest ? refundPlan(p, p.left) : null,
        })),
      };
    });
    a.post('/admin/api/payments/:id/refund', async (req) => {
      const { id } = parse(Id, req.params);
      const b = parse(
        z.object({
          how: z.enum(['unused', 'full']),
          amount: z.number().int().min(100),
          note: z.string().trim().max(200).default(''),
        }),
        req.body,
      );
      return { status: (await startRefund(id, b, config.ADMIN_EMAIL)).status };
    });
    a.post('/admin/api/payments/:id/check', async (req) => {
      const { id } = parse(Id, req.params);
      const p = await settle(id).catch(() => {
        throw new ApiError(503, 'pay_down');
      });
      if (!p) throw new ApiError(404, 'not_found');
      return { status: p.status };
    });

    a.get('/admin/api/settings', getSettings);
    a.put('/admin/api/settings', async (req) => {
      const b = parse(
        z.strictObject({ features: Features, signup: Signup, sales: Sales }),
        req.body,
      );
      await tx(async (c) => {
        for (const k of ['features', 'signup', 'sales'])
          await c.q('update settings set value = $2, updated_at = now() where key = $1', [k, b[k]]);
        await audit(c, 'settings', '', b);
      });
      return getSettings();
    });

    a.get('/admin/api/reels', async (req) => {
      const f = parse(
        z.object({
          status: z.enum(['', 'failed', 'working', 'ready']).default(''),
          page: z.coerce.number().int().min(1).max(10000).default(1),
        }),
        req.query,
      );
      const rows = await q(
        `select r.id, r.user_id as "userId", u.phone, s.name as shop, r.status, r.step, r.template, r.error_code as "errorCode", r.renders,
           r.created_at as "createdAt", r.output_key, r.thumb_key,
           (select error from job_runs j where j.reel_id = r.id and not j.ok order by j.id desc limit 1) as error,
           count(*) over()::int as total
         from reels r join users u on u.id = r.user_id join shops s on s.id = r.shop_id
         where r.deleted_at is null and r.status <> 'draft'
           and ($1 = '' or ($1 = 'working' and r.status in ('analysing','queued','rendering')) or r.status = $1)
         order by r.created_at desc, r.id limit ${PAGE} offset $2`,
        [f.status, (f.page - 1) * PAGE],
      );
      return {
        total: rows[0]?.total ?? 0,
        pageSize: PAGE,
        reels: await Promise.all(
          rows.map(async ({ total: _t, output_key, thumb_key, ...r }) => ({
            ...r,
            thumbUrl: thumb_key ? await storage.getUrl(thumb_key) : null,
            videoUrl: output_key ? await storage.getUrl(output_key) : null,
          })),
        ),
      };
    });
    a.post('/admin/api/reels/:id/retry', async (req) => {
      const { id } = parse(Id, req.params);
      const r = await one(
        "select r.*, u.features from reels r join users u on u.id = r.user_id where r.id = $1 and r.status = 'failed' and r.deleted_at is null",
        [id],
      );
      if (!r) throw new ApiError(409, 'not_ready');
      const next = await renderReel(
        { id: r.user_id, features: r.features },
        id,
        `admin-${Date.now()}`,
      );
      await audit({ q }, 'reel_retry', id);
      return { status: next.status };
    });

    a.get('/admin/api/audit', async () => ({
      entries: await q(
        'select id::int, actor, action, target, detail, created_at as "createdAt" from audit_log order by id desc limit 100',
      ),
    }));
  });
}
