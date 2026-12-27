// @ts-check
// First-time setup: makes .env with random secrets and downloads the background removal model.
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = path.join(server, '..', '.env');
if (existsSync(env)) console.log('.env is already there; left as it is.');
else {
  const password = randomBytes(12).toString('base64url');
  let t = await readFile(`${env}.example`, 'utf8');
  t = t.replace(
    /^(JWT_ACCESS_SECRET|OTP_HASH_SECRET|ADMIN_SESSION_SECRET|FILE_SIGNING_SECRET)=$/gm,
    (_, k) => `${k}=${randomBytes(32).toString('hex')}`,
  );
  t = t.replace(/^ADMIN_PASSWORD=$/m, `ADMIN_PASSWORD=${password}`);
  await writeFile(env, t, { mode: 0o600 });
  console.log(
    `Made .env\n  Admin login: admin@example.com\n  Admin password: ${password}\n  (change both in .env whenever you like)`,
  );
}

const SUM = '75da6c8d2f8096ec743d071951be73b4a8bc7b3e51d9a6625d63644f90ffeedb';
const model = path.join(server, 'models', 'silueta.onnx');
const ok = (b) => createHash('sha256').update(b).digest('hex') === SUM;
if (existsSync(model) && ok(await readFile(model))) console.log('Photo model is ready.');
else {
  console.log('Downloading the photo model (43 MB)...');
  const r = await fetch(
    'https://github.com/danielgatis/rembg/releases/download/v0.0.0/silueta.onnx',
  );
  const b = Buffer.from(await r.arrayBuffer());
  if (!r.ok || !ok(b))
    throw new Error('The photo model did not download properly. Please run this again.');
  await mkdir(path.dirname(model), { recursive: true });
  await writeFile(model, b);
  console.log('Photo model is ready.');
}
for (const tool of ['ffmpeg', 'ffprobe'])
  if (spawnSync(tool, ['-version']).status !== 0)
    console.log(`Still needed: ${tool}. Install FFmpeg, then open a new terminal.`);

const need = createRequire(import.meta.url);
const cli = path.join(
  path.dirname(need.resolve('hyperframes/package.json')),
  'bin',
  'hyperframes.mjs',
);
console.log('Checking the browser that draws the reels...');
const chrome = spawnSync(process.execPath, [cli, 'browser', 'ensure'], { encoding: 'utf8' });
console.log(
  chrome.status === 0
    ? 'Browser is ready.'
    : 'Still needed: Google Chrome. Install it, then run this again.',
);
