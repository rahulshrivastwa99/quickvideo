// @ts-check
// Everything the phone app uses.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { logout, refresh, requestCode, requireUser, verifyCode } from '../auth.js';
import { config } from '../config.js';
import { one, q, tx } from '../db.js';
import { TEMPLATES } from '../engine/compose.js';
import { ApiError, Id, parse } from '../errors.js';
import { featuresFor } from '../features.js';
import {
  MIMES,
  createReel,
  deleteReel,
  deleteUser,
  extOf,
  getReel,
  renderReel,
  showReel,
  startReel,
} from '../reels.js';
import { buying, settle, showPayment, startPayment } from '../payments.js';
import { removeFiles } from '../queue.js';
import { limit } from '../redis.js';
import { storage } from '../storage.js';

const Phone = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, '').replace(/^(\+91|0091|91(?=\d{10}$)|0)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'not an Indian mobile number'))
  .transform((s) => `+91${s}`);
export { Phone };
const line = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' '));
const Token = z.object({ refreshToken: z.string().min(20).max(200) });
const Shop = z.object({
  name: line(40).pipe(z.string().min(1)),
  place: line(60).default(''),
  whatsapp: z.union([z.literal(''), Phone]).default(''),
});
const Fields = z.object({
  product: line(40).optional(),
  price: z.number().int().min(1).max(9999999).nullable().optional(),
  features: z
    .array(line(28).pipe(z.string().min(1)))
    .max(3)
    .optional(),
  text: line(1200).optional(),
});
const Style = z.enum(/** @type {[string, ...string[]]} */ (TEMPLATES));
const Key = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const NewReel = z.object({
  clientKey: Key,
  shopId: z.uuid(),
  template: Style.default('bazaar'),
  music: z.boolean().default(true),
  script: line(1200).default(''),
  fields: Fields.default({}),
  files: z
    .array(
      z.object({
        kind: z.enum(['clip', 'photo']),
        mime: z.enum(MIMES),
        size: z.number().int().min(1),
      }),
    )
    .min(1)
    .max(11),
});

const showShop = async (s) => ({
  id: s.id,
  name: s.name,
  place: s.place,
  whatsapp: s.whatsapp,
  logoUrl: s.logo_key ? await storage.getUrl(s.logo_key) : null,
});

/** @param {import('fastify').FastifyInstance} app */
export async function appRoutes(app) {
  app.get('/v1/config', async () => ({
    minVersion: config.MIN_APP_VERSION,
    latestVersion: config.LATEST_APP_VERSION,
    buying: config.PAYMENTS_PROVIDER,
    speech: config.STT_PROVIDER,
  }));

  app.post('/v1/auth/otp', async (req) => {
    const { phone } = parse(z.object({ phone: Phone }), req.body);
    return { ok: true, devCode: await requestCode(phone, req.ip) };
  });
  app.post('/v1/auth/verify', async (req) => {
    const b = parse(
      z.object({ phone: Phone, code: z.string().regex(/^\d{6}$/), device: line(80).default('') }),
      req.body,
    );
    return verifyCode(b.phone, b.code, b.device, req.ip);
  });
  app.post('/v1/auth/refresh', async (req) => refresh(parse(Token, req.body).refreshToken));
  app.post('/v1/auth/logout', async (req) => {
    await logout(parse(Token, req.body).refreshToken);
    return { ok: true };
  });

  app.register(async (/** @type {any} */ me) => {
    me.addHook('preHandler', requireUser);
    me.addHook('preHandler', async (req) => limit(`user:${req.user.id}`, 240, 60));

    me.get('/v1/me', async (req) => {
      const u = req.user;
      const shops = await q(
        'select * from shops where user_id = $1 and deleted_at is null order by created_at',
        [u.id],
      );
      q('update users set last_seen_at = now() where id = $1', [u.id]).catch(() => {});
      return {
        user: { id: u.id, phone: u.phone, lang: u.lang, credits: u.credits },
        shops: await Promise.all(shops.map(showShop)),
        features: await featuresFor(u),
      };
    });
    me.patch('/v1/me', async (req) => {
      const { lang } = parse(z.object({ lang: z.enum(['hi', 'en']) }), req.body);
      await q('update users set lang = $2 where id = $1', [req.user.id, lang]);
      return { ok: true };
    });
    me.delete('/v1/me', async (req) => {
      await deleteUser(req.user.id);
      return { ok: true };
    });
    me.post('/v1/auth/logout-all', async (req) => {
      await q('update sessions set revoked_at = now() where user_id = $1 and revoked_at is null', [
        req.user.id,
      ]);
      await q('delete from devices where user_id = $1', [req.user.id]);
      return { ok: true };
    });

    me.post('/v1/shops', async (req) => {
      const b = parse(Shop, req.body);
      const f = await featuresFor(req.user);
      const shop = await tx(async (c) => {
        await c.one('select id from users where id = $1 for update', [req.user.id]);
        const { n } = await c.one(
          'select count(*)::int as n from shops where user_id = $1 and deleted_at is null',
          [req.user.id],
        );
        if (n >= f.maxShops) throw new ApiError(403, 'shop_limit');
        return c.one(
          'insert into shops (user_id, name, place, whatsapp) values ($1,$2,$3,$4) returning *',
          [req.user.id, b.name, b.place, b.whatsapp],
        );
      });
      return showShop(shop);
    });
    const myShop = async (req) => {
      const s = await one(
        'select * from shops where id = $1 and user_id = $2 and deleted_at is null',
        [parse(Id, req.params).id, req.user.id],
      );
      if (!s) throw new ApiError(404, 'not_found');
      return s;
    };
    me.put('/v1/shops/:id', async (req) => {
      const s = await myShop(req);
      const b = parse(Shop, req.body);
      return showShop(
        await one('update shops set name=$2, place=$3, whatsapp=$4 where id=$1 returning *', [
          s.id,
          b.name,
          b.place,
          b.whatsapp,
        ]),
      );
    });
    me.delete('/v1/shops/:id', async (req) => {
      const s = await myShop(req);
      await q('update shops set deleted_at = now(), logo_key = null where id = $1', [s.id]);
      await removeFiles([s.logo_key]);
      return { ok: true };
    });
    // Logo: ask for an address, send the picture there, then confirm.
    me.post('/v1/shops/:id/logo', async (req) => {
      const s = await myShop(req);
      const b = parse(
        z.object({
          mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
          size: z
            .number()
            .int()
            .min(1)
            .max(config.MAX_PHOTO_MB * 1048576),
        }),
        req.body,
      );
      const key = `logo/${s.id}/${randomUUID()}.${extOf(b.mime)}`;
      return { key, url: await storage.putUrl(key, b.mime, b.size) };
    });
    me.put('/v1/shops/:id/logo', async (req) => {
      const s = await myShop(req);
      const { key } = parse(z.object({ key: z.string().max(200).nullable() }), req.body);
      if (key && (!key.startsWith(`logo/${s.id}/`) || !(await storage.size(key))))
        throw new ApiError(409, 'upload_not_done');
      const next = await one('update shops set logo_key = $2 where id = $1 returning *', [
        s.id,
        key,
      ]);
      if (s.logo_key !== key) await removeFiles([s.logo_key]);
      return showShop(next);
    });

    me.get('/v1/reels', async (req) => {
      const { cursor } = parse(z.object({ cursor: z.string().max(200).optional() }), req.query);
      const f = await featuresFor(req.user);
      /** @type {string[] | null} */
      let after = null;
      if (cursor) {
        after = Buffer.from(cursor, 'base64url').toString().split('|');
        parse(z.tuple([z.string().regex(/^[\d :.+-]+$/), z.uuid()]), after);
      }
      const rows = await q(
        `select *, created_at::text as at from reels where user_id = $1 and deleted_at is null and status <> 'draft'
         and ($2::timestamptz is null or (created_at, id) < ($2::timestamptz, $3::uuid))
         order by created_at desc, id desc limit 21`,
        [req.user.id, after?.[0] ?? null, after?.[1] ?? null],
      );
      const page = rows.slice(0, 20);
      const last = page.at(-1);
      return {
        reels: await Promise.all(page.map((r) => showReel(r, f))),
        next:
          rows.length > 20 && last
            ? Buffer.from(`${last.at}|${last.id}`).toString('base64url')
            : null,
      };
    });
    const full = async (req, r) => showReel(r, await featuresFor(req.user), { full: true });
    const idOf = (req) => parse(Id, req.params).id;
    me.post('/v1/reels', async (req) => createReel(req.user, parse(NewReel, req.body)));
    me.get('/v1/reels/:id', async (req) => full(req, await getReel(req.user.id, idOf(req))));
    me.post('/v1/reels/:id/start', async (req) => full(req, await startReel(req.user, idOf(req))));
    me.patch('/v1/reels/:id', async (req) => {
      const r = await getReel(req.user.id, idOf(req));
      const b = parse(
        z.object({
          template: Style.optional(),
          music: z.boolean().optional(),
          fields: Fields.optional(),
        }),
        req.body,
      );
      const f = await featuresFor(req.user);
      if (b.template && !f.templates.includes(b.template)) throw new ApiError(403, 'style_locked');
      const next = await one(
        `update reels set template = coalesce($2, template), music = coalesce($3, music), fields = fields || $4, updated_at = now()
         where id = $1 and status in ('needs_check','ready','failed') and deleted_at is null returning *`,
        [r.id, b.template ?? null, b.music ?? null, b.fields ?? {}],
      );
      if (!next) throw new ApiError(409, 'already_working');
      return full(req, next);
    });
    me.post('/v1/reels/:id/render', async (req) => {
      const { renderKey } = parse(z.object({ renderKey: Key }), req.body);
      const user = req.user;
      return full(req, await renderReel(user, idOf(req), renderKey));
    });
    // A clip that could not be read can be tried again without paying.
    me.post('/v1/reels/:id/retry', async (req) => {
      const r = await getReel(req.user.id, idOf(req));
      if (r.status !== 'failed' || r.transcript) throw new ApiError(409, 'not_ready');
      await q(
        "update reels set status = 'draft', error_code = null where id = $1 and status = 'failed'",
        [r.id],
      );
      return full(req, await startReel(req.user, r.id));
    });
    me.get('/v1/reels/:id/download', async (req) => {
      const r = await getReel(req.user.id, idOf(req));
      if (!r.output_key) throw new ApiError(409, 'not_ready');
      return { url: await storage.getUrl(r.output_key, `reel-${r.id.slice(0, 8)}.mp4`) };
    });
    me.delete('/v1/reels/:id', async (req) => {
      const r = await getReel(req.user.id, idOf(req));
      if (['queued', 'rendering'].includes(r.status)) throw new ApiError(409, 'already_working');
      await deleteReel(r.id);
      return { ok: true };
    });

    me.get('/v1/packs', async (req) => ({
      buying: await buying(),
      packs: (await q('select * from packs where active order by position, credits')).map((p) => ({
        id: p.id,
        name: req.user.lang === 'en' ? p.name_en : p.name_hi,
        credits: p.credits,
        priceInr: p.price_inr,
      })),
    }));
    me.get('/v1/credits', async (req) => ({
      credits: req.user.credits,
      entries: await q(
        'select id::int, amount, reason, created_at as "createdAt" from credit_entries where user_id = $1 order by id desc limit 50',
        [req.user.id],
      ),
      payments: (
        await q(
          'select * from payments where user_id = $1 and payment_id is not null order by created_at desc limit 20',
          [req.user.id],
        )
      ).map(showPayment),
    }));
    me.post('/v1/payments', async (req) => {
      const b = parse(
        z.object({
          packId: z.uuid(),
          priceInr: z.number().int().min(1),
          credits: z.number().int().min(1),
        }),
        req.body,
      );
      await limit(`pay:${req.user.id}`, 15, 600);
      return startPayment(req.user, b);
    });
    me.get('/v1/payments/:id', async (req) => {
      const { id } = parse(Id, req.params);
      let p = await one('select * from payments where id = $1 and user_id = $2', [id, req.user.id]);
      if (!p) throw new ApiError(404, 'not_found');
      if (['open', 'closed'].includes(p.status)) {
        await limit(`pay-look:${req.user.id}`, 60, 60);
        p = await settle(id).catch(() => p);
      }
      const u = await one('select credits from users where id = $1', [req.user.id]);
      return { ...showPayment(p), creditsNow: u.credits };
    });

    me.post('/v1/devices', async (req) => {
      const b = parse(
        z.object({
          token: z.string().regex(/^Expo(nent)?PushToken\[[\w-]{10,200}\]$/),
          platform: z.enum(['android', 'ios']),
          appVersion: line(20).default(''),
        }),
        req.body,
      );
      // A phone belongs to whoever signed in on it last.
      await q(
        `insert into devices (user_id, session_id, token, platform, app_version) values ($1,$2,$3,$4,$5)
         on conflict (token) do update set user_id = $1, session_id = $2, platform = $4, app_version = $5, last_seen_at = now()`,
        [req.user.id, req.user.session_id, b.token, b.platform, b.appVersion],
      );
      return { ok: true };
    });
    me.delete('/v1/devices', async (req) => {
      await q('delete from devices where user_id = $1 and session_id = $2', [
        req.user.id,
        req.user.session_id,
      ]);
      return { ok: true };
    });
  });
}
