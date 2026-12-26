// @ts-check
// Turns timed words and confirmed facts into cuts, caption lines and scenes. No AI here, so it is easy to test.
import { mentions, norm, saysCall, saysPrice, saysRange } from './text.js';

/** @typedef {{t: string, s: number, e: number}} Word */
/** @typedef {{type: string, start: number, end: number, photos?: number[]}} Scene */
const F = 30;
const frame = (t) => Math.round(t * F) / F;
const GAP = 0.35;

/** Parts of the clip to keep. @param {[number, number][]} speech @returns {[number, number][]} */
export function makeCuts(speech, duration) {
  /** @type {[number, number][]} */
  const out = [];
  for (const [a, b] of [...speech].sort((x, y) => x[0] - y[0])) {
    const s = Math.max(0, a - 0.1);
    const e = Math.min(duration, b + 0.14);
    const last = out[out.length - 1];
    if (last && s - last[1] < GAP - 0.24) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  const cuts = out
    .map(
      ([a, b]) =>
        /** @type {[number, number]} */ ([
          frame(a),
          Math.min(Math.floor(duration * F) / F, frame(b)),
        ]),
    )
    .filter(([a, b]) => b - a > 0.2);
  return cuts.length ? cuts : [[0, Math.floor(duration * F) / F]];
}

/** @param {Word[]} words @returns {[number, number][]} */
export function speechFromWords(words) {
  /** @type {[number, number][]} */
  const out = [];
  for (const w of words) {
    const last = out[out.length - 1];
    if (last && w.s - last[1] < GAP) last[1] = Math.max(last[1], w.e);
    else out.push([w.s, w.e]);
  }
  return out;
}

/** Spread a known text over the parts where someone speaks. @returns {Word[]} */
export function spreadScript(script, speech) {
  const words = script.split(/\s+/).filter(Boolean);
  const weight = (t) =>
    [...norm(t)].length + 1.5 + (/\d/.test(t) ? 7 : 0) + (/[।.!?]$/.test(t) ? 1 : 0);
  const total = words.reduce((a, t) => a + weight(t), 0);
  const time = speech.reduce((a, [s, e]) => a + e - s, 0);
  if (!words.length || !time) return [];
  const out = [];
  let seg = 0;
  let used = 0;
  for (const t of words) {
    let d = (weight(t) / total) * time;
    while (seg < speech.length - 1 && speech[seg][1] - speech[seg][0] - used < d * 0.5) {
      seg++;
      used = 0;
    }
    const s = speech[seg][0] + used;
    d = Math.min(d, speech[seg][1] - s);
    out.push({ t, s, e: s + d });
    used += d;
  }
  return out;
}

/** Words for the captions, after any change the shopkeeper made. */
export function captionWords(transcript, text) {
  const { words, speech } = transcript;
  if (text === undefined || text === transcript.text)
    return words.length ? words : spreadScript(transcript.text, speech);
  const parts = text.split(/\s+/).filter(Boolean);
  if (parts.length === words.length) return words.map((w, i) => ({ ...w, t: parts[i] }));
  return spreadScript(text, words.length ? speechFromWords(words) : speech);
}

/** Move words from clip time to reel time. @param {Word[]} words @param {[number, number][]} cuts */
export function remap(words, cuts) {
  const out = [];
  let at = 0;
  const starts = cuts.map(([a, b]) => {
    const s = at;
    at += b - a;
    return s;
  });
  for (const w of words) {
    const mid = (w.s + w.e) / 2;
    const i = cuts.findIndex(([a, b]) => mid >= a - 0.05 && mid <= b + 0.05);
    if (i < 0) continue;
    const [a, b] = cuts[i];
    out.push({
      t: w.t,
      s: starts[i] + Math.max(0, w.s - a),
      e: starts[i] + Math.min(b - a, w.e - a),
      cut: i,
    });
  }
  return { words: out, length: at };
}

/** Caption lines: short, and broken where the speaker pauses or a sentence ends. */
export function makeLines(words) {
  const lines = [];
  let cur = [];
  const chars = () => cur.reduce((a, w) => a + [...w.t].length + 1, 0);
  words.forEach((w, i) => {
    if (
      cur.length &&
      ((w.cut !== cur[0].cut && cur.length > 1) ||
        chars() + [...w.t].length > 36 ||
        cur.length >= 8)
    ) {
      lines.push(cur);
      cur = [];
    }
    cur.push(w);
    if (/[।.!?]$/.test(w.t) && !/\d\.$/.test(w.t) && words[i + 1]) {
      lines.push(cur);
      cur = [];
    }
  });
  if (cur.length) lines.push(cur);
  // A single leftover word joins its neighbour.
  for (let i = lines.length - 1; i > 0; i--) {
    if (lines[i].length === 1 && lines[i - 1].length < 8 && !/[।.!?]$/.test(lines[i - 1].at(-1).t))
      lines[i - 1].push(...lines.splice(i, 1)[0]);
  }
  return lines.map((ws) => ({
    start: ws[0].s,
    end: ws.at(-1).e,
    words: ws,
    text: ws.map((w) => w.t).join(' '),
  }));
}

const END = 2.6;
/**
 * @param {ReturnType<typeof makeLines>} lines
 * @param {{product: string, price: number | null, features: string[]}} f
 * @returns {{scenes: Scene[], total: number}}
 */
export function makeScenes(lines, length, f, photoCount) {
  /** @type {Scene[]} */
  const scenes = [{ type: 'opening', start: 0, end: length }];
  const used = new Set();
  let next = 0;
  const photo = () => (photoCount ? next++ % photoCount : 0);
  const pick = (type, start) => {
    used.add(type);
    const p =
      type === 'range' ? [...Array(Math.min(3, photoCount)).keys()] : photoCount ? [photo()] : [];
    scenes.push({ type, start, end: length, photos: p });
  };
  const last = lines.at(-1);
  const callEnds =
    lines.length > 2 && last && saysCall(last.text) && !(f.price && saysPrice(last.text));
  const body = callEnds ? lines.slice(0, -1) : lines;
  // Show the product when it is named. Only when nobody names it does it come in on the second line.
  const named = body.findIndex((l, i) => i > 0 && mentions(l.text, f.product));
  const productAt = named > 0 ? named : 1;
  body.forEach((l, i) => {
    if (i === 0) return;
    const t = l.text;
    if (f.price && !used.has('price') && saysPrice(t)) return pick('price', l.start);
    if (f.features.length && !used.has('features') && f.features.some((x) => mentions(t, x)))
      return pick('features', l.start);
    if (photoCount >= 2 && !used.has('range') && saysRange(t)) return pick('range', l.start);
    if (photoCount && !used.has('product') && i === productAt) return pick('product', l.start);
    if (scenes.at(-1)?.type === 'opening' && i < productAt) return;
    if (scenes.at(-1)?.type !== 'talk') scenes.push({ type: 'talk', start: l.start, end: length });
  });
  // Facts the shopkeeper confirmed but did not say still appear, over a long stretch of talking.
  for (const type of ['price', 'features', 'product']) {
    if (
      used.has(type) ||
      (type === 'price' && !f.price) ||
      (type === 'features' && !f.features.length) ||
      (type === 'product' && !photoCount)
    )
      continue;
    const closed = scenes.map((s, i) => ({ s, i, d: (scenes[i + 1]?.start ?? length) - s.start }));
    const room = closed
      .filter((x) => (x.s.type === 'talk' && x.d > 1.8) || (x.s.type === 'opening' && x.d > 4))
      .sort((a, b) => b.d - a.d)[0];
    if (!room) continue;
    if (room.s.type === 'talk' && room.d < 4) {
      used.add(type);
      Object.assign(room.s, { type, photos: photoCount ? [photo()] : [] });
    } else {
      const at = room.s.start + room.d / 2;
      used.add(type);
      scenes.splice(room.i + 1, 0, {
        type,
        start: at,
        end: length,
        photos: photoCount ? [photo()] : [],
      });
      const back = at + 2.4;
      if (room.s.start + room.d - back > 1)
        scenes.splice(room.i + 2, 0, { type: 'talk', start: back, end: length });
    }
  }
  const endStart = callEnds && last ? last.start : length;
  scenes.push({ type: 'end', start: endStart, end: 0, photos: photoCount ? [0] : [] });
  // Each scene arrives just before its words. Very short ones are folded into the one before.
  const out = [];
  scenes.forEach((s, i) => {
    const start = i ? frame(Math.max(0, s.start - 0.3)) : 0;
    if (out.length && s.type !== 'end' && (scenes[i + 1]?.start ?? length) - 0.3 - start < 1)
      return;
    out.push({ ...s, start });
  });
  const total = frame(Math.max(length + 0.5, endStart + END));
  out.forEach((s, i) => (s.end = out[i + 1]?.start ?? total));
  return { scenes: out, total };
}
