// @ts-check
// Acts like the phone app against a running server, from login to a finished reel.
// npm run flow -- clip.mp4 photo1.jpg photo2.jpg
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { config } from '../src/config.js';

const [clip, ...photos] = process.argv.slice(2);
if (!clip) {
  console.log('Use: npm run flow -- clip.mp4 photo1.jpg photo2.jpg');
  process.exit(1);
}
const MIME = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
let token = '';
const call = async (method, url, body) => {
  const r = await fetch(`http://localhost:${config.API_PORT}${url}`, {
    method,
    headers: {
      ...(token && { authorization: `Bearer ${token}` }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${j.error.code} ${j.error.message}`);
  return j;
};
const phone = `9${String(Date.now()).slice(-9)}`;
const { devCode } = await call('POST', '/v1/auth/otp', { phone });
if (!devCode) throw new Error('This check needs SMS_PROVIDER=mock and NODE_ENV=development');
token = (await call('POST', '/v1/auth/verify', { phone, code: devCode })).accessToken;
const shop = await call('POST', '/v1/shops', {
  name: 'शर्मा शू हाउस',
  place: 'सदर बाज़ार',
  whatsapp: phone,
});
const files = await Promise.all(
  [clip, ...photos].map(async (f, i) => ({
    kind: i ? 'photo' : 'clip',
    mime: MIME[path.extname(f).toLowerCase()],
    data: await readFile(f),
  })),
);
let reel = await call('POST', '/v1/reels', {
  clientKey: randomUUID(),
  shopId: shop.id,
  script:
    process.env.FLOW_SCRIPT ||
    'नमस्ते, शर्मा शू हाउस में आपका स्वागत है। ये देखिए, हमारा नया स्नीकर। हल्का है, और पूरे दिन आराम देता है। तीन रंग मिलेंगे। दाम सिर्फ़ ₹999। आज ही दुकान पर आइए।',
  files: files.map((f) => ({ kind: f.kind, mime: f.mime, size: f.data.length })),
});
for (const [i, u] of reel.uploads.entries()) {
  const r = await fetch(u.url, {
    method: 'PUT',
    headers: { 'content-type': u.mime },
    body: files[i].data,
  });
  if (!r.ok) throw new Error(`upload: ${r.status}`);
}
await call('POST', `/v1/reels/${reel.id}/start`, {});
const wait = async (...until) => {
  let last = '';
  for (;;) {
    reel = await call('GET', `/v1/reels/${reel.id}`);
    const now = `${reel.status} ${reel.step || ''}`;
    if (now !== last) console.log(new Date().toLocaleTimeString(), (last = now));
    if (until.includes(reel.status)) return;
    if (reel.status === 'failed') throw new Error(`failed: ${reel.errorCode}`);
    await new Promise((r) => setTimeout(r, 1500));
  }
};
await wait('needs_check');
console.log('heard:', JSON.stringify(reel.fields));
await call('POST', `/v1/reels/${reel.id}/render`, { renderKey: randomUUID() });
await wait('ready');
const { url } = await call('GET', `/v1/reels/${reel.id}/download`);
await writeFile('flow-reel.mp4', Buffer.from(await (await fetch(url)).arrayBuffer()));
console.log(
  `Finished: flow-reel.mp4, ${reel.duration.toFixed(1)} s. Credits left: ${(await call('GET', '/v1/me')).user.credits}`,
);
