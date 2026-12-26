// @ts-check
import { cp, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT, config } from '../config.js';
import { FONT_FILES, chunks, compose } from './compose.js';
import { preparePhoto } from './cutout.js';
import { makeMatte } from './matte.js';
import { ffmpeg, input, probe, speechParts } from './media.js';
import { makeCuts, makeLines, makeScenes, remap, speechFromWords, spreadScript } from './plan.js';
import { run } from './run.js';

const need = createRequire(import.meta.url);
const pkg = (name) => path.join(ROOT, 'node_modules', name);
const W = 1080;
const H = 1920;

/** Checks a clip and pulls out its sound. */
export async function readClip(file, dir, maxSeconds) {
  const info = await probe(file).catch(() => null);
  if (!info?.video || !/mp4|mov|webm|matroska|3gp/.test(info.format))
    throw new ReelError('clip_bad');
  if (!info.audio) throw new ReelError('clip_silent');
  if (info.duration < 3) throw new ReelError('clip_short');
  if (info.duration > maxSeconds + 2) throw new ReelError('clip_long');
  const wav = path.join(dir, 'voice.wav');
  await ffmpeg([...input(file), '-vn', '-ac', '1', '-ar', '16000', wav]);
  return { info, wav, speech: await speechParts(wav, info.duration) };
}

export class ReelError extends Error {
  /** @param {string} code */
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/**
 * @param {{dir: string, clip: string, speech: [number, number][], duration: number, words: {t: string, s: number, e: number}[], timed: boolean, script: string,
 *  photos: string[], logo?: string, template: string, lang: 'hi'|'en', music: boolean, watermark: boolean,
 *  shop: {name: string, place: string, phone: string}, product: string, price: number|null, features: string[]}} j
 * @param {(step: string) => Promise<void> | void} [onStep]
 */
export async function makeReel(j, onStep = () => {}) {
  const dir = path.join(j.dir, 'page');
  const assets = path.join(dir, 'assets');
  await rm(dir, { recursive: true, force: true });
  await mkdir(assets, { recursive: true });

  await onStep('cut');
  const words = j.words.length ? j.words : spreadScript(j.script, j.speech);
  const speech = j.timed && words.length ? speechFromWords(words) : j.speech;
  const cuts = makeCuts(speech, j.duration);
  const moved = remap(words, cuts);
  const lines = makeLines(moved.words);
  const { scenes, total } = makeScenes(lines, moved.length, j, j.photos.length);
  const starts = [];
  cuts.reduce((at, [a, b]) => (starts.push(at), at + b - a), 0);
  // Tall clips fill the frame. Wide ones sit over a blurred copy of themselves.
  const { video } = await probe(j.clip);
  const tall = video && video.w / video.h < 0.8;
  const frame = tall
    ? `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=bicubic,crop=${W}:${H}`
    : `split[x][y];[x]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,gblur=sigma=14,eq=brightness=-0.12,scale=${W}:${H}[bg];[y]scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2`;
  const parts = cuts
    .map(
      ([a, b], i) =>
        `[v0]trim=${a.toFixed(3)}:${b.toFixed(3)},setpts=PTS-STARTPTS[v${i + 1}];[a0]atrim=${a.toFixed(3)}:${b.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=${(b - a - 0.03).toFixed(3)}:d=0.03[a${i + 1}]`,
    )
    .map((s, i) => s.replace('[v0]', `[vs${i}]`).replace('[a0]', `[as${i}]`));
  const n = cuts.length;
  const graph =
    `[0:v]fps=30,${frame},setsar=1,eq=contrast=1.04:saturation=1.12,split=${n}${cuts.map((_, i) => `[vs${i}]`).join('')};` +
    `[0:a]aresample=48000,highpass=f=85,afftdn=nr=12:nf=-32,asplit=${n}${cuts.map((_, i) => `[as${i}]`).join('')};` +
    `${parts.join(';')};${cuts.map((_, i) => `[v${i + 1}][a${i + 1}]`).join('')}concat=n=${n}:v=1:a=1[v][a]`;
  const clip = path.join(assets, 'clip.mp4');
  const voice = path.join(j.dir, 'cut.wav');
  await ffmpeg(
    [
      ...input(j.clip),
      '-filter_complex',
      graph,
      '-map',
      '[v]',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '17',
      '-g',
      '15',
      '-pix_fmt',
      'yuv420p',
      clip,
      '-map',
      '[a]',
      '-ac',
      '1',
      voice,
    ],
    180000,
  );

  await onStep('photos');
  const photos = [];
  for (const [i, p] of j.photos.entries()) {
    const r = await preparePhoto(p, path.join(assets, `p${i}`)).catch(() => null);
    if (r) photos.push({ src: path.basename(r.file), cut: r.cut, w: r.w, h: r.h });
  }
  if (j.photos.length && !photos.length) throw new ReelError('photo_bad');
  if (j.logo)
    await sharp(j.logo)
      .rotate()
      .resize(400, 400, { fit: 'inside' })
      .png()
      .toFile(path.join(assets, 'logo.png'));

  /** @type {Record<string, {matte?: string, mode: 'behind'|'top'|'tag', y: number}>} */
  const heads = {};
  for (const [i, s] of scenes.entries()) {
    if (s.type !== 'opening' && s.type !== 'price') continue;
    const dur = Math.min(s.end, moved.length) - s.start;
    const m =
      dur > 0.6
        ? await makeMatte(clip, s.start, dur, path.join(assets, `m${i}.webm`)).catch(
            (err) => (console.warn('matte skipped:', err.message), null),
          )
        : null;
    const tallText = (s.type === 'price' ? 430 : 560) / H;
    if (!m) heads[i] = { mode: 'top', y: 200 };
    else {
      // The words tuck in just behind the top of the head.
      const y = Math.max(190 / H, Math.min(0.24, m.top - tallText * 0.72));
      const hidden = m.cover(y, y + tallText);
      heads[i] =
        hidden > 0.42
          ? { mode: 'tag', y: 0 }
          : { mode: 'behind', y: Math.round(y * H), matte: `m${i}.webm` };
    }
  }

  await onStep('captions');
  const sound = path.join(ROOT, 'assets', 'sound');
  const cues = scenes.slice(1).map((s) => ['whoosh', Math.max(0, s.start - 0.08), 0.3]);
  for (const s of scenes) {
    if (s.type === 'price') cues.push(['bell', s.start + 1, 0.4]);
    if (s.type === 'features')
      j.features.forEach((_, k) =>
        cues.push(['pop', s.start + 0.2 + k * Math.min(0.6, (s.end - s.start) / 5), 0.4]),
      );
  }
  const music = ['bazaar', 'shringar', 'saaf'].includes(j.template) ? j.template : 'bazaar';
  const mixIn = [
    '-i',
    voice,
    '-stream_loop',
    '-1',
    '-i',
    path.join(sound, `${music}.m4a`),
    ...cues.flatMap(([f]) => ['-i', path.join(sound, `${f}.m4a`)]),
  ];
  const mix =
    `[0:a]apad,atrim=0:${total},acompressor=threshold=-20dB:ratio=3:attack=8:release=140:makeup=4,asplit[v][key];` +
    `[1:a]atrim=0:${total},volume=${j.music ? 0.32 : 0},afade=t=out:st=${(total - 1.1).toFixed(2)}:d=1.1[m];[m][key]sidechaincompress=threshold=0.03:ratio=7:attack=15:release=320[md];` +
    cues
      .map(
        ([, at, vol], k) =>
          `[${k + 2}:a]volume=${vol},adelay=${Math.round(Number(at) * 1000)}:all=1[c${k}];`,
      )
      .join('') +
    `[v][md]${cues.map((_, k) => `[c${k}]`).join('')}amix=inputs=${cues.length + 2}:normalize=0:duration=first,aformat=channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=9[o]`;
  await ffmpeg([
    ...mixIn,
    '-filter_complex',
    mix,
    '-map',
    '[o]',
    '-t',
    String(total),
    '-ar',
    '48000',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    path.join(assets, 'mix.m4a'),
  ]);

  for (const [p, f, w] of FONT_FILES)
    for (const s of ['devanagari', 'latin'])
      await cp(
        path.join(pkg(`@fontsource/${p}`), 'files', `${f}-${s}-${w}-normal.woff2`),
        path.join(assets, `${f}-${s}-${w}-normal.woff2`),
      );
  await cp(path.join(pkg('gsap'), 'dist', 'gsap.min.js'), path.join(assets, 'gsap.min.js'));
  const captions = chunks(lines, [j.product, ...j.features].filter(Boolean));
  await writeFile(
    path.join(dir, 'index.html'),
    compose({
      template: j.template,
      lang: j.lang,
      shop: { ...j.shop, ...(j.logo && { logo: 'logo.png' }) },
      product: j.product,
      price: j.price,
      features: j.features,
      scenes,
      total,
      clipLength: Math.floor(moved.length * 30) / 30,
      captions,
      photos,
      heads,
      watermark: j.watermark,
    }),
  );
  await writeFile(path.join(dir, 'package.json'), '{"private":true}');

  await onStep('render');
  const out = path.join(j.dir, 'reel.mp4');
  const cli = path.join(
    path.dirname(need.resolve('hyperframes/package.json')),
    'bin',
    'hyperframes.mjs',
  );
  await run(
    process.execPath,
    [
      cli,
      'render',
      dir,
      '-o',
      out,
      '-q',
      'looks',
      '-f',
      '30',
      '--quiet',
      '--sdr',
      '--max-bitrate',
      '8M',
    ],
    {
      timeout: config.RENDER_TIMEOUT_SECONDS * 1000,
      cwd: j.dir,
      env: {
        HYPERFRAMES_SKIP_SKILLS: '1',
        DO_NOT_TRACK: '1',
        HYPERFRAMES_RENDER_LOCK: config.RENDER_CONCURRENCY > 1 ? 'off' : 'on',
      },
    },
  );

  await onStep('verify');
  const got = await probe(out);
  if (
    got.video?.w !== W ||
    got.video?.h !== H ||
    !got.audio ||
    Math.abs(got.duration - total) > 0.5 ||
    (await stat(out)).size < 100000
  )
    throw new Error('the finished file failed its check');
  const { err } = await run('ffmpeg', [
    '-hide_banner',
    '-nostdin',
    '-i',
    out,
    '-vf',
    'scale=108:-2,blackdetect=d=1:pix_th=0.05',
    '-an',
    '-f',
    'null',
    '-',
  ]);
  if (/black_start/.test(err)) throw new Error('the finished file has a blank stretch');
  const best =
    scenes.find((s) => s.type === 'price') || scenes.find((s) => s.type === 'product') || scenes[0];
  const thumb = path.join(j.dir, 'thumb.jpg');
  await ffmpeg([
    '-ss',
    Math.min(best.start + 1.5, best.end - 0.1).toFixed(2),
    '-i',
    out,
    '-frames:v',
    '1',
    '-vf',
    'scale=540:-2',
    '-q:v',
    '4',
    thumb,
  ]);
  return { out, thumb, duration: got.duration, scenes, lines: lines.map((l) => l.text), heads };
}
