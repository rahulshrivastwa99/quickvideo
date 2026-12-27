// @ts-check
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { UnrecoverableError } from 'bullmq';
import { config } from './config.js';
import { sweepPayments } from './payments.js';
import { one, q } from './db.js';
import { ReelError, makeReel, readClip } from './engine/reel.js';
import { captionWords } from './engine/plan.js';
import { spokenLang } from './engine/text.js';
import { featuresFor } from './features.js';
import { pushTo } from './providers/push.js';
import { transcribe } from './providers/stt.js';
import { understand } from './providers/understand.js';
import { addAnalyse, addPush, addRender, removeFiles } from './queue.js';
import { deleteReel, failReel } from './reels.js';
import { storage } from './storage.js';

async function withFolder(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'qv-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
async function timed(reelId, step, attempt, fn) {
  const t = Date.now();
  const save = (ok, error) =>
    q('insert into job_runs (reel_id, step, attempt, ms, ok, error) values ($1,$2,$3,$4,$5,$6)', [
      reelId,
      step,
      attempt,
      Date.now() - t,
      ok,
      error,
    ]).catch(() => {});
  try {
    const out = await fn();
    await save(true, null);
    return out;
  } catch (err) {
    await save(false, String(err.message).slice(0, 500));
    // A clip that cannot be used will not get better by trying again.
    if (err instanceof ReelError)
      throw Object.assign(new UnrecoverableError(err.code), { reelCode: err.code });
    throw err;
  }
}

/** Listens to the clip and fills in product, price and good points. */
export async function analyse(job) {
  const { reelId } = job.data;
  const r = await one(
    `select r.*, u.features from reels r join users u on u.id = r.user_id where r.id = $1 and r.status = 'analysing' and r.deleted_at is null`,
    [reelId],
  );
  if (!r) return;
  await timed(reelId, 'analyse', job.attemptsMade + 1, () =>
    withFolder(async (dir) => {
      const media = await one("select * from media where reel_id = $1 and kind = 'clip'", [reelId]);
      if (!media) throw new ReelError('clip_bad');
      const file = path.join(dir, `clip${path.extname(media.key)}`);
      await storage.toFile(media.key, file);
      const { maxClipSeconds } = await featuresFor(r);
      const { info, wav, speech } = await readClip(file, dir, maxClipSeconds);
      const { words, text } = await transcribe(wav, r.script);
      const found = await understand(text);
      // What the shopkeeper typed always wins over what we heard.
      const fields = {
        product: r.fields.product || found.product,
        price: r.fields.price ?? found.price,
        features: r.fields.features?.length ? r.fields.features : found.features,
      };
      const saved = await one(
        `update reels set status = 'needs_check', step = null, fields = $2, transcript = $3, updated_at = now()
         where id = $1 and status = 'analysing' and deleted_at is null returning user_id`,
        [reelId, fields, { text, words, speech, duration: info.duration }],
      );
      if (saved) await addPush(saved.user_id, 'check', reelId);
    }),
  );
}

export async function render(job) {
  const { reelId, renderKey } = job.data;
  const r = await one(
    `update reels set status = 'rendering', step = 'cut', updated_at = now()
     where id = $1 and render_key = $2 and status in ('queued','rendering') and deleted_at is null returning *`,
    [reelId, renderKey],
  );
  if (!r) return;
  await timed(reelId, 'render', job.attemptsMade + 1, () =>
    withFolder(async (dir) => {
      const [media, shop, user] = await Promise.all([
        q('select * from media where reel_id = $1 order by kind, position', [reelId]),
        one('select * from shops where id = $1', [r.shop_id]),
        one('select * from users where id = $1', [r.user_id]),
      ]);
      const clip = media.find((m) => m.kind === 'clip');
      if (!clip || !shop || !user) throw new ReelError('files_gone');
      const get = async (key, name) => {
        const file = path.join(dir, `${name}${path.extname(key)}`);
        await storage.toFile(key, file);
        return file;
      };
      const photos = [];
      for (const m of media)
        if (m.kind === 'photo') photos.push(await get(m.key, `photo${m.position}`));
      const f = await featuresFor(user);
      const words = captionWords(r.transcript, r.fields.text);
      const out = await makeReel(
        {
          dir,
          clip: await get(clip.key, 'clip'),
          speech: r.transcript.speech,
          duration: r.transcript.duration,
          words,
          timed: r.transcript.words.length > 0,
          script: r.transcript.text,
          photos,
          logo: shop.logo_key ? await get(shop.logo_key, 'logo').catch(() => undefined) : undefined,
          template: r.template,
          lang: spokenLang(r.fields.text ?? r.transcript.text, user.lang),
          music: r.music,
          watermark: f.watermark,
          shop: { name: shop.name, place: shop.place, phone: shop.whatsapp.replace('+91', '') },
          product: r.fields.product || '',
          price: r.fields.price ?? null,
          features: r.fields.features || [],
        },
        async (step) => {
          await q(
            "update reels set step = $3, updated_at = now() where id = $1 and render_key = $2 and status = 'rendering'",
            [reelId, renderKey, step],
          );
        },
      );
      const base = `reels/${reelId}/${renderKey.toLowerCase()}`;
      const keys = [`${base}.mp4`, `${base}.jpg`];
      await storage.fromFile(keys[0], out.out, 'video/mp4');
      await storage.fromFile(keys[1], out.thumb, 'image/jpeg');
      const saved = await one(
        `update reels n set status = 'ready', step = null, output_key = $3, thumb_key = $4, duration = $5, renders = n.renders + 1,
           finished_at = now(), updated_at = now()
         from (select id, output_key, thumb_key from reels where id = $1 for update) o
         where n.id = o.id and n.render_key = $2 and n.status = 'rendering' and n.deleted_at is null
         returning n.user_id, o.output_key as old_out, o.thumb_key as old_thumb`,
        [reelId, renderKey, keys[0], keys[1], out.duration],
      );
      if (!saved) return removeFiles(keys);
      await removeFiles([saved.old_out, saved.old_thumb].filter((k) => k && !keys.includes(k)));
      await addPush(saved.user_id, 'ready', reelId);
    }),
  );
}

/** After the last try. */
export async function gaveUp(job, err) {
  const { reelId, renderKey } = job.data;
  const code = err.reelCode || (err instanceof UnrecoverableError ? err.message : 'server');
  const r = await failReel(reelId, /^[a-z_]{3,20}$/.test(code) ? code : 'server', renderKey);
  if (r) await addPush(r.user_id, 'failed', reelId);
}

export async function chores(job) {
  const d = job.data;
  if (job.name === 'push') return pushTo(d.userId, d.kind, d.reelId);
  if (job.name === 'files') {
    for (const k of d.keys) await storage.remove(k);
    return;
  }
  if (job.name === 'sweep') return sweep();
  if (job.name === 'clean') return clean();
}

/** Puts back jobs that were lost, and gives up on reels that have been stuck for long. */
export async function sweep() {
  const old = await q(
    "select id, render_key, status from reels where status in ('analysing','queued','rendering') and updated_at < now() - interval '45 minutes'",
  );
  for (const r of old) {
    const f = await failReel(r.id, 'server', r.status === 'analysing' ? undefined : r.render_key);
    if (f) await addPush(f.user_id, 'failed', r.id);
  }
  const waiting = await q(
    "select id, render_key, status from reels where status in ('analysing','queued') and deleted_at is null and updated_at < now() - interval '2 minutes'",
  );
  for (const r of waiting)
    await (r.status === 'analysing' ? addAnalyse(r.id) : addRender(r.id, r.render_key));
  await sweepPayments();
}

/** Once a day: old recordings, old reels, unfinished drafts and used-up codes. */
export async function clean() {
  const raw = await q(
    `delete from media m using reels r where r.id = m.reel_id and r.status not in ('analysing','queued','rendering')
     and m.created_at < now() - make_interval(days => $1) returning m.key`,
    [config.RAW_RETENTION_DAYS],
  );
  await removeFiles(raw.map((m) => m.key));
  const gone = await q(
    `select id from reels where deleted_at is null and ((status = 'draft' and created_at < now() - interval '7 days')
     or (status not in ('analysing','queued','rendering') and updated_at < now() - make_interval(days => $1)))`,
    [config.REEL_RETENTION_DAYS],
  );
  for (const r of gone) await deleteReel(r.id);
  await q("delete from otps where expires_at < now() - interval '1 day'");
  await q(
    "delete from sessions where expires_at < now() or revoked_at < now() - interval '30 days'",
  );
  await q("delete from job_runs where created_at < now() - interval '90 days'");
}
