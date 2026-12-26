// @ts-check
// Makes a reel without the app: node scripts/reel.js job.json out.mp4
import { mkdtemp, readFile, copyFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { makeReel, readClip } from '../src/engine/reel.js';

const [, , jobFile, out = 'reel.mp4'] = process.argv;
if (!jobFile) {
  console.log('Use: npm run reel -- job.json out.mp4');
  process.exit(1);
}
const job = JSON.parse(await readFile(jobFile, 'utf8'));
const dir = await mkdtemp(path.join(os.tmpdir(), 'qv-'));
const { info, speech } = await readClip(job.clip, dir, 30);
let t = Date.now();
const r = await makeReel(
  {
    words: [],
    timed: false,
    music: true,
    watermark: false,
    lang: 'hi',
    template: 'bazaar',
    features: [],
    price: null,
    ...job,
    dir,
    speech,
    duration: info.duration,
  },
  (s) => {
    console.log(`${((Date.now() - t) / 1000).toFixed(1)}s ${s}`);
  },
);
await copyFile(r.out, out);
console.log(
  `${((Date.now() - t) / 1000).toFixed(1)}s done`,
  JSON.stringify({
    out,
    dir,
    duration: r.duration,
    heads: r.heads,
    scenes: r.scenes.map((s) => [s.type, +s.start.toFixed(2)]),
  }),
);
