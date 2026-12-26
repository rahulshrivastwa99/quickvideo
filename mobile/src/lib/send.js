// Sends the draft: makes the reel once, uploads what is missing, then starts the work.
import { api } from './api';
import { upload } from './files';

/** @param {(part: number) => void} onProgress 0 to 1 */
export async function sendDraft(d, onProgress) {
  const files = [{ kind: 'clip', ...d.clip }, ...d.photos.map((p) => ({ kind: 'photo', ...p }))];
  const reel = await api('POST', '/v1/reels', {
    clientKey: d.clientKey,
    shopId: d.shopId,
    template: d.template,
    music: d.music,
    script: d.script,
    fields: {
      ...(d.product && { product: d.product }),
      ...(d.price && { price: Number(d.price) }),
      ...(d.points.some(Boolean) && { features: d.points.filter(Boolean) }),
    },
    files: files.map((f) => ({ kind: f.kind, mime: f.mime, size: f.size })),
  });
  if (reel.status !== 'draft') return reel.id;
  const total = files.reduce((a, f) => a + f.size, 0) || 1;
  let done = 0;
  for (const u of reel.uploads) {
    const f = u.kind === 'clip' ? files[0] : files[1 + u.position];
    if (!u.done) await upload(u.url, f, (n) => onProgress(Math.min(1, (done + n) / total)));
    done += f.size;
    onProgress(done / total);
  }
  await api('POST', `/v1/reels/${reel.id}/start`, {});
  return reel.id;
}
