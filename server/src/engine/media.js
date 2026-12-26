// @ts-check
import { run } from './run.js';

const FF = ['-v', 'error', '-nostdin', '-y'];
// Only local files are ever read, so a crafted playlist cannot make FFmpeg open an address.
const LOCAL = ['-protocol_whitelist', 'file,pipe'];
export const ffmpeg = (args, timeout) => run('ffmpeg', [...FF, ...args], { timeout });
export const input = (f) => [...LOCAL, '-i', f];

export async function probe(file) {
  const { out } = await run(
    'ffprobe',
    [
      '-v',
      'error',
      ...LOCAL,
      '-show_entries',
      'format=duration,format_name:stream=codec_type,codec_name,width,height:stream_side_data=rotation',
      '-of',
      'json',
      file,
    ],
    { timeout: 20000 },
  );
  const j = JSON.parse(out);
  const v = j.streams?.find((s) => s.codec_type === 'video');
  const turn =
    Math.abs(Number(v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation || 0)) %
      180 ===
    90;
  return {
    format: String(j.format?.format_name || ''),
    duration: Number(j.format?.duration) || 0,
    video: v
      ? { w: turn ? v.height : v.width, h: turn ? v.width : v.height, codec: v.codec_name }
      : null,
    audio: j.streams?.some((s) => s.codec_type === 'audio') || false,
  };
}

/** Finds the parts with speech, using a level that follows how noisy the shop is. @returns {Promise<[number, number][]>} */
export async function speechParts(wav, duration) {
  const level = await run('ffmpeg', [
    '-hide_banner',
    '-nostdin',
    '-i',
    wav,
    '-af',
    'volumedetect',
    '-f',
    'null',
    '-',
  ]);
  const mean = Number(/mean_volume: (-?[\d.]+)/.exec(level.err)?.[1] ?? -30);
  const noise = Math.max(-45, Math.min(-28, mean - 14));
  const { err } = await run('ffmpeg', [
    '-hide_banner',
    '-nostdin',
    '-i',
    wav,
    '-af',
    `silencedetect=n=${noise}dB:d=0.35`,
    '-f',
    'null',
    '-',
  ]);
  const quiet = [];
  for (const m of err.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (m[1] === 'start') quiet.push([Math.max(0, Number(m[2])), duration]);
    else if (quiet.length) quiet[quiet.length - 1][1] = Number(m[2]);
  }
  const parts = [];
  let at = 0;
  for (const [a, b] of quiet) {
    if (a - at > 0.15) parts.push([at, a]);
    at = b;
  }
  if (duration - at > 0.15) parts.push([at, duration]);
  return /** @type {[number, number][]} */ (parts);
}
