// @ts-check
// Lifts the speaker (and whatever they hold) off the background, so a headline can sit behind them.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as ort from 'onnxruntime-node';
import { ROOT } from '../config.js';
import { ffmpeg, input } from './media.js';

const MODEL = path.join(ROOT, 'models', 'silueta.onnx');
const N = 320;
const FPS = 15;
let session;

function frames(file, start, dur) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', [
      '-v',
      'error',
      '-nostdin',
      '-ss',
      String(start),
      '-t',
      String(dur),
      ...input(file),
      '-vf',
      `fps=${FPS},scale=${N}:${N}`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-',
    ]);
    /** @type {Buffer[]} */
    const out = [];
    const timer = setTimeout(() => p.kill('SIGKILL'), 60000);
    p.stdout.on('data', (d) => out.push(d));
    p.on('error', reject);
    p.on('close', (c) => {
      clearTimeout(timer);
      if (c === 0) resolve(Buffer.concat(out));
      else reject(new Error('could not read frames'));
    });
  });
}

/**
 * @returns {Promise<null | {file: string, top: number, cover: (y0: number, y1: number) => number}>}
 * top: where the head begins, 0 to 1 of the height. cover: how much of a band the person hides.
 */
export async function makeMatte(clip, start, dur, dest) {
  if (!existsSync(MODEL)) return null;
  session ??= await ort.InferenceSession.create(MODEL, { intraOpNumThreads: 4 });
  const raw = await frames(clip, start, dur);
  const size = N * N * 3;
  const count = Math.floor(raw.length / size);
  if (count < 5) return null;
  const masks = Buffer.alloc(count * N * N);
  const sum = new Float32Array(N * N);
  let prev = new Float32Array(N * N);
  let good = 0;
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let f = 0; f < count; f++) {
    const x = new Float32Array(3 * N * N);
    for (let i = 0; i < N * N; i++)
      for (let c = 0; c < 3; c++)
        x[c * N * N + i] = (raw[f * size + i * 3 + c] / 255 - mean[c]) / std[c];
    const r = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, N, N]),
    });
    const m = /** @type {Float32Array} */ (r[session.outputNames[0]].data);
    const now = new Float32Array(N * N);
    let solid = 0;
    let soft = 0;
    for (let i = 0; i < N * N; i++) {
      const v = f ? m[i] * 0.65 + prev[i] * 0.35 : m[i];
      now[i] = v;
      if (v > 0.85) solid++;
      else if (v > 0.15) soft++;
      const g = Math.max(0, Math.min(1, (v - 0.25) / 0.5));
      sum[i] += g;
      masks[f * N * N + i] = Math.round(g * 255);
    }
    const area = solid / (N * N);
    if (area > 0.08 && area < 0.85 && soft / Math.max(1, solid) < 0.5) good++;
    prev = now;
  }
  if (good / count < 0.85) return null;
  let top = 1;
  for (let y = 0; y < N && top === 1; y++) {
    let w = 0;
    for (let x = 0; x < N; x++) w += sum[y * N + x] / count;
    if (w > N * 0.1) top = y / N;
  }
  const cover = (y0, y1) => {
    let a = 0;
    let n = 0;
    for (let y = Math.floor(y0 * N); y < Math.min(N, y1 * N); y++)
      for (let x = Math.floor(N * 0.06); x < N * 0.94; x++, n++) a += sum[y * N + x] / count;
    return n ? a / n : 0;
  };
  const maskFile = `${dest}.gray`;
  await writeFile(maskFile, masks);
  await ffmpeg(
    [
      '-ss',
      String(start),
      '-t',
      String(dur),
      ...input(clip),
      '-f',
      'rawvideo',
      '-pix_fmt',
      'gray',
      '-s',
      `${N}x${N}`,
      '-r',
      String(FPS),
      '-i',
      maskFile,
      '-filter_complex',
      '[1:v]fps=30,scale=1080:1920:flags=bicubic,gblur=sigma=2[m];[0:v]fps=30,format=yuva420p[v];[v][m]alphamerge[o]',
      '-map',
      '[o]',
      '-an',
      '-c:v',
      'libvpx-vp9',
      '-pix_fmt',
      'yuva420p',
      '-deadline',
      'realtime',
      '-cpu-used',
      '7',
      '-row-mt',
      '1',
      '-b:v',
      '9M',
      '-g',
      '30',
      '-auto-alt-ref',
      '0',
      dest,
    ],
    150000,
  );
  return { file: dest, top, cover };
}
