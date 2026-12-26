// @ts-check
// Prepares a product photo: upright, sensible size, and with its background removed when the result is trustworthy.
import { existsSync } from 'node:fs';
import path from 'node:path';
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import { ROOT } from '../config.js';

const MODEL = path.join(ROOT, 'models', 'silueta.onnx');
const N = 320;
/** @type {Promise<ort.InferenceSession> | undefined} */
let session;

async function alphaFor(img, w, h) {
  session ??= ort.InferenceSession.create(MODEL, { intraOpNumThreads: 2 });
  const s = await session;
  const raw = await sharp(img).removeAlpha().resize(N, N, { fit: 'fill' }).raw().toBuffer();
  const x = new Float32Array(3 * N * N);
  let max = 1;
  for (const v of raw) if (v > max) max = v;
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < N * N; i++)
    for (let c = 0; c < 3; c++) x[c * N * N + i] = (raw[i * 3 + c] / max - mean[c]) / std[c];
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, N, N]) });
  const m = /** @type {Float32Array} */ (out[s.outputNames[0]].data).subarray(0, N * N);
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of m) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const g = Buffer.alloc(N * N);
  let solid = 0;
  let soft = 0;
  let edge = 0;
  for (let i = 0; i < N * N; i++) {
    const v = (m[i] - lo) / (hi - lo || 1);
    if (v > 0.9) solid++;
    else if (v > 0.1) soft++;
    const cx = i % N;
    const cy = (i / N) | 0;
    if (v > 0.5 && (cx < 2 || cy < 2 || cx > N - 3 || cy > N - 3)) edge++;
    g[i] = Math.max(0, Math.min(255, Math.round((v - 0.12) * 1.3 * 255)));
  }
  const area = solid / (N * N);
  // Trust the mask only if the item is a clear, whole shape inside the photo.
  const good =
    hi > 0.7 && area > 0.05 && area < 0.8 && soft / Math.max(1, solid) < 0.35 && edge < N * 0.35;
  const alpha = await sharp(g, { raw: { width: N, height: N, channels: 1 } })
    .resize(w, h, { fit: 'fill', kernel: 'cubic' })
    .blur(0.8)
    .extractChannel(0)
    .raw()
    .toBuffer();
  return { good, alpha };
}

/** @returns {Promise<{cut: boolean, w: number, h: number, file: string, bright: number}>} */
export async function preparePhoto(src, destBase) {
  const img = await sharp(src, { limitInputPixels: 80e6 })
    .rotate()
    .toColourspace('srgb')
    .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 1 })
    .toBuffer();
  const { width: w = 0, height: h = 0, hasAlpha } = await sharp(img).metadata();
  const bright = (await sharp(img).greyscale().stats()).channels[0].mean;
  const already = hasAlpha && !(await sharp(img).stats()).isOpaque;
  if (already || existsSync(MODEL)) {
    try {
      let rgba = img;
      let good = true;
      if (!already) {
        const r = await alphaFor(img, w, h);
        good = r.good;
        rgba = await sharp(await sharp(img).removeAlpha().toBuffer())
          .joinChannel(r.alpha, { raw: { width: w, height: h, channels: 1 } })
          .png({ compressionLevel: 1 })
          .toBuffer();
      }
      if (good) {
        const file = `${destBase}.png`;
        const t = await sharp(rgba)
          .trim({ background: '#00000000', threshold: 8 })
          .png()
          .toFile(file);
        if (t.width > 80 && t.height > 80)
          return { cut: true, w: t.width, h: t.height, file, bright };
      }
    } catch (err) {
      console.warn('background removal skipped:', /** @type {Error} */ (err).message);
    }
  }
  const file = `${destBase}.jpg`;
  await sharp(img).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toFile(file);
  return { cut: false, w, h, file, bright };
}
