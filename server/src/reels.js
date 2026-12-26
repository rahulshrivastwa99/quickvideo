// @ts-check
// Everything that may happen to a reel, in one place. The API, worker and admin panel all use these.
import { addAnalyse, addRender, removeFiles } from './queue.js';
import { moveCredits } from './credits.js';
import { config } from './config.js';
import { one, q, tx } from './db.js';
import { ApiError } from './errors.js';
import { featuresFor } from './features.js';
import { storage } from './storage.js';

const EXT = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};
export const MIMES = /** @type {[string, ...string[]]} */ (Object.keys(EXT));
export const extOf = (mime) => EXT[mime];
const BUSY = "('analysing','queued','rendering')";

export async function getReel(userId, id) {
  const r = await one('select * from reels where id = $1 and user_id = $2 and deleted_at is null', [
    id,
    userId,
  ]);
  if (!r) throw new ApiError(404, 'not_found');
  return r;
}

/** @param {any} r @param {any} f features @param {{full?: boolean}} [o] */
export async function showReel(r, f, { full = false } = {}) {
  const out = {
    id: r.id,
    shopId: r.shop_id,
    status: r.status,
    step: r.step,
    template: r.template,
    music: r.music,
    fields: r.fields,
    duration: r.duration,
    errorCode: r.error_code,
    createdAt: r.created_at,
    nextIsFree: r.renders < r.charged * (1 + f.freeChanges),
    thumbUrl: r.thumb_key ? await storage.getUrl(r.thumb_key) : null,
  };
  if (!full) return out;
  const media = await q('select * from media where reel_id = $1 order by kind, position', [r.id]);
  return {
    ...out,
    script: r.script,
    text: r.fields.text ?? r.transcript?.text ?? '',
    canChange: media.some((m) => m.kind === 'clip' && m.uploaded),
    videoUrl: r.output_key ? await storage.getUrl(r.output_key) : null,
    photos: await Promise.all(
      media
        .filter((m) => m.kind === 'photo' && m.uploaded)
        .map(async (m) => ({ id: m.id, url: await storage.getUrl(m.key) })),
    ),
    uploads:
      r.status === 'draft'
        ? await Promise.all(
            media.map(async (m) => ({
              id: m.id,
              kind: m.kind,
              position: m.position,
              mime: m.mime,
              size: Number(m.size),
              done: m.uploaded,
              url: m.uploaded ? null : await storage.putUrl(m.key, m.mime, Number(m.size)),
            })),
          )
        : [],
  };
}

export async function createReel(user, b) {
  const f = await featuresFor(user);
  const old = await one('select * from reels where user_id = $1 and client_key = $2', [
    user.id,
    b.clientKey,
  ]);
  if (old?.deleted_at) throw new ApiError(404, 'not_found');
  if (old) return showReel(old, f, { full: true });
  const clips = b.files.filter((x) => x.kind === 'clip');
  const photos = b.files.filter((x) => x.kind === 'photo');
  if (clips.length !== 1) throw new ApiError(400, 'invalid', 'send exactly one clip');
  if (photos.length > f.maxPhotos) throw new ApiError(400, 'too_many_photos');
  for (const x of b.files) {
    if (!x.mime.startsWith(x.kind === 'clip' ? 'video/' : 'image/'))
      throw new ApiError(400, 'invalid', 'wrong kind of file');
    if (x.size > (x.kind === 'clip' ? config.MAX_VIDEO_MB : config.MAX_PHOTO_MB) * 1048576)
      throw new ApiError(413, 'file_too_big');
  }
  if (!f.templates.includes(b.template)) throw new ApiError(403, 'style_locked');
  const shop = await one(
    'select id from shops where id = $1 and user_id = $2 and deleted_at is null',
    [b.shopId, user.id],
  );
  if (!shop) throw new ApiError(400, 'shop_needed');
  const reel = await tx(async (c) => {
    const r = await c.one(
      `insert into reels (user_id, shop_id, client_key, template, music, script, fields) values ($1,$2,$3,$4,$5,$6,$7)
       on conflict (user_id, client_key) do nothing returning *`,
      [user.id, shop.id, b.clientKey, b.template, b.music, b.script, b.fields],
    );
    if (!r) return null;
    let n = 0;
    for (const x of [...clips, ...photos]) {
      const position = x.kind === 'clip' ? 0 : n++;
      const m = await c.one('select gen_random_uuid() as id', []);
      await c.q(
        'insert into media (id, reel_id, kind, position, key, mime, size) values ($1,$2,$3,$4,$5,$6,$7)',
        [m.id, r.id, x.kind, position, `raw/${r.id}/${m.id}.${EXT[x.mime]}`, x.mime, x.size],
      );
    }
    return r;
  });
  return showReel(
    reel ??
      (await one('select * from reels where user_id = $1 and client_key = $2', [
        user.id,
        b.clientKey,
      ])),
    f,
    { full: true },
  );
}

async function checkRoom(c, user, f, exceptId) {
  // Locking the customer row makes "how many are running" and "start one more" a single step.
  await c.one('select id from users where id = $1 for update', [user.id]);
  const { n } = await c.one(
    `select count(*)::int as n from reels where user_id = $1 and id <> $2 and status in ${BUSY} and deleted_at is null`,
    [user.id, exceptId],
  );
  if (n >= f.activeReels) throw new ApiError(429, 'reels_running');
}

export async function startReel(user, id) {
  const r = await getReel(user.id, id);
  if (r.status !== 'draft') return r;
  const media = await q('select * from media where reel_id = $1 and not uploaded', [id]);
  for (const m of media) {
    const size = await storage.size(m.key);
    if (size !== Number(m.size)) throw new ApiError(409, 'upload_not_done', m.id);
    await q('update media set uploaded = true where id = $1', [m.id]);
  }
  const f = await featuresFor(user);
  const next = await tx(async (c) => {
    await checkRoom(c, user, f, id);
    return c.one(
      "update reels set status = 'analysing', step = 'listen', error_code = null, updated_at = now() where id = $1 and status = 'draft' returning *",
      [id],
    );
  });
  if (next) await addAnalyse(id);
  return next || getReel(user.id, id);
}

/** Starts a render. The same renderKey never starts or charges twice. */
export async function renderReel(user, id, renderKey) {
  const f = await featuresFor(user);
  const out = await tx(async (c) => {
    await checkRoom(c, user, f, id);
    const r = await c.one(
      'select * from reels where id = $1 and user_id = $2 and deleted_at is null for update',
      [id, user.id],
    );
    if (!r) throw new ApiError(404, 'not_found');
    if (r.render_key === renderKey) return { r, isNew: false };
    if (['queued', 'rendering', 'analysing'].includes(r.status))
      throw new ApiError(409, 'already_working');
    if (r.status === 'draft' || !r.transcript) throw new ApiError(409, 'not_ready');
    const clip = await c.one("select id from media where reel_id = $1 and kind = 'clip'", [id]);
    if (!clip) throw new ApiError(410, 'files_gone');
    if (!f.templates.includes(r.template)) throw new ApiError(403, 'style_locked');
    const pay = r.renders >= r.charged * (1 + f.freeChanges);
    if (pay) await moveCredits(c, user.id, -1, 'reel', `${id}:${renderKey}`);
    const next = await c.one(
      `update reels set status = 'queued', step = 'wait', render_key = $2, charged = charged + $3,
       error_code = null, updated_at = now() where id = $1 returning *`,
      [id, renderKey, pay ? 1 : 0],
    );
    return { r: next, isNew: true };
  });
  if (out.isNew) await addRender(id, renderKey);
  return out.r;
}

/** Marks a reel as failed and gives back the credit that this try used. Safe to call twice. */
export async function failReel(id, code, renderKey) {
  return tx(async (c) => {
    const r = await c.one(
      `update reels set status = 'failed', step = null, error_code = $2, updated_at = now()
       where id = $1 and status in ${BUSY} and ($3::text is null or render_key = $3) returning *`,
      [id, code, renderKey ?? null],
    );
    if (!r) return null;
    if (renderKey) {
      const ref = `${id}:${renderKey}`;
      const paid = await c.one(
        "select id from credit_entries where user_id = $1 and reason = 'reel' and ref = $2",
        [r.user_id, ref],
      );
      if (paid && (await moveCredits(c, r.user_id, 1, 'refund', ref)))
        await c.q('update reels set charged = charged - 1 where id = $1', [id]);
    }
    return r;
  });
}

export async function deleteReel(id) {
  const keys = await tx(async (c) => {
    const r = await c.one(
      'update reels set deleted_at = now() where id = $1 and deleted_at is null returning *',
      [id],
    );
    if (!r) return [];
    const m = await c.q('delete from media where reel_id = $1 returning key', [id]);
    return [r.output_key, r.thumb_key, ...m.map((x) => x.key)];
  });
  await removeFiles(keys);
}

export async function deleteUser(userId) {
  const rows = await q(
    `select key from media m join reels r on r.id = m.reel_id where r.user_id = $1
     union all select output_key from reels where user_id = $1 union all select thumb_key from reels where user_id = $1
     union all select logo_key from shops where user_id = $1`,
    [userId],
  );
  await tx(async (c) => {
    const u = await c.one('delete from users where id = $1 returning phone', [userId]);
    if (u) await c.q('delete from otps where phone = $1', [u.phone]);
  });
  await removeFiles(rows.map((r) => r.key));
}
