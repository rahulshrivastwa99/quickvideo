// @ts-check
// Builds the web page that HyperFrames films. Shop text only ever enters as data, never as markup.
import { mentions } from './text.js';

const THEMES = {
  bazaar: {
    head: 'Baloo',
    body: 'Baloo',
    key: '#FFC21A',
    ink: '#17120D',
    paper: '#FFF8E8',
    a: '#FFC21A',
    aInk: '#17120D',
    b: '#0A4F8C',
    hot: '#D92B1F',
    bands: ['#F2E7CF', '#FFC21A', '#D92B1F'],
    rays: true,
    pop: 'back.out(1.6)',
    t: 1,
    scale: 1,
    round: 40,
  },
  shringar: {
    head: 'Rozha',
    body: 'Mukta',
    key: '#F3CF7A',
    ink: '#2A0D18',
    paper: '#FBF1E4',
    a: '#5B1230',
    aInk: '#F9E3B4',
    b: '#5B1230',
    hot: '#8E1C45',
    bands: ['#FBF1E4', '#E9CDB4', '#5B1230'],
    rays: false,
    pop: 'power3.out',
    t: 1.5,
    scale: 0.94,
    round: 460,
  },
  saaf: {
    head: 'Mukta',
    body: 'Mukta',
    key: '#7DF0C0',
    ink: '#0E1B24',
    paper: '#FFFFFF',
    a: '#FFFFFF',
    aInk: '#0E1B24',
    b: '#0F6B57',
    hot: '#0F6B57',
    bands: ['#F1F5F4', '#D5EDE5', '#0F6B57'],
    rays: false,
    pop: 'power4.out',
    t: 0.9,
    scale: 0.92,
    round: 28,
  },
};
export const TEMPLATES = Object.keys(THEMES);

const WORDS = {
  hi: { only: 'सिर्फ़', call: 'आज ही आइए', make: 'Quick Video से बनी' },
  en: { only: 'Only', call: 'Visit today', make: 'Made with Quick Video' },
};
const deva = 'U+0900-097F,U+1CD0-1CFF,U+200C-200D,U+20A8,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF';
const latin = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02DC,U+2000-206F,U+2122';
const face = (name, file, weight) =>
  ['devanagari', 'latin']
    .map(
      (s) =>
        `@font-face{font-family:${name};font-weight:${weight};src:url(assets/${file}-${s}-${weight}-normal.woff2) format("woff2");unicode-range:${s === 'latin' ? latin : deva}}`,
    )
    .join('');
export const FONT_FILES = [
  ['baloo-2', 'baloo-2', 800],
  ['baloo-2', 'baloo-2', 600],
  ['mukta', 'mukta', 800],
  ['mukta', 'mukta', 600],
  ['rozha-one', 'rozha-one', 400],
];

/** Two to four words at a time, the way people read on a phone. */
export function chunks(lines, keys) {
  const out = [];
  for (const l of lines) {
    let cur = [];
    const n = () => cur.reduce((a, w) => a + [...w.t].length + 1, 0);
    const parts = [];
    for (const w of l.words) {
      if (cur.length && (cur.length >= 4 || n() + [...w.t].length > 20)) {
        parts.push(cur);
        cur = [];
      }
      cur.push(w);
    }
    if (cur.length === 1 && parts.length && [...cur[0].t].length < 6) parts.at(-1).push(cur[0]);
    else if (cur.length) parts.push(cur);
    for (const p of parts)
      out.push({
        s: p[0].s,
        e: p.at(-1).e,
        w: p.map((w) => ({
          t: w.t.replace(/[,।]+$/u, ''),
          s: w.s,
          k: keys.some((k) => mentions(w.t, k)) || /\d/.test(w.t),
        })),
      });
  }
  out.forEach((c, i) => (c.e = Math.min(out[i + 1]?.s ?? c.e + 0.4, c.e + 0.6)));
  return out;
}

/**
 * @param {{template: string, lang: 'hi'|'en', shop: {name: string, place: string, phone: string, logo?: string}, product: string, price: number|null,
 *  features: string[], scenes: any[], total: number, clipLength: number, captions: any[], photos: {src: string, cut: boolean, w: number, h: number}[],
 *  heads: Record<string, {matte?: string, mode: 'behind'|'top'|'tag', y: number}>, watermark: boolean}} r
 */
export function compose(r) {
  const theme = THEMES[r.template] || THEMES.bazaar;
  const data = JSON.stringify({ ...r, theme, words: WORDS[r.lang] || WORDS.hi })
    .replace(/</g, '\\u003c')
    .replace(/\u2028|\u2029/g, ' ');
  const f3 = (n) => Number(n).toFixed(3);
  const mattes = r.scenes
    .map((s, i) => ({ s, i, h: r.heads[i] }))
    .filter((x) => x.h?.matte)
    .map(
      ({ s, i, h }) =>
        `<div class="full zoomed" id="mw${i}" style="z-index:3"><video class="vid" id="m${i}" src="assets/${h.matte}" muted playsinline data-start="${f3(s.start)}" data-duration="${f3(Math.min(s.end, r.clipLength) - s.start)}" data-track-index="${10 + i}"></video></div>`,
    )
    .join('\n');
  return `<!doctype html>
<html lang="${r.lang === 'en' ? 'en' : 'hi'}" data-resolution="portrait"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920">
<meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline' data: blob:">
<script src="assets/gsap.min.js"></script><style>
${face('Baloo', 'baloo-2', 800)}${face('Baloo', 'baloo-2', 600)}${face('Mukta', 'mukta', 800)}${face('Mukta', 'mukta', 600)}${face('Rozha', 'rozha-one', 400)}
*{margin:0;padding:0;box-sizing:border-box}html,body{width:1080px;height:1920px;overflow:hidden;background:${theme.ink}}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:${theme.body},sans-serif;font-weight:800;color:${theme.ink}}
.full{position:absolute;inset:0;overflow:hidden}.vid{position:absolute;inset:0;width:1080px;height:1920px;object-fit:cover}
.abs{position:absolute}.h{font-family:${theme.head},Baloo,sans-serif;font-weight:${theme.head === 'Rozha' ? 400 : 800};white-space:nowrap;text-align:center;left:0;width:1080px;line-height:1.08}
.over{color:#fff;text-shadow:0 6px 0 rgba(0,0,0,.35),0 0 34px rgba(0,0,0,.45)}
.pill{display:inline-block;background:${theme.a};color:${theme.aInk};border-radius:18px;padding:12px 30px 4px;font-size:52px;line-height:1.25;white-space:nowrap;text-shadow:none}
.cap{position:absolute;left:50px;right:50px;bottom:470px;z-index:8;text-align:center;font-size:92px;line-height:1.24;color:#fff;-webkit-text-stroke:14px rgba(12,10,8,.92);paint-order:stroke fill;text-wrap:balance}
.cap span{display:inline-block;white-space:nowrap}.cap .k{color:${theme.key}}
.photo{position:absolute}.photo img{display:block;width:100%;height:100%;object-fit:contain}
.framed{background:#fff;padding:18px;border-radius:${Math.min(44, theme.round)}px;box-shadow:0 26px 60px rgba(0,0,0,.28)}.framed img{object-fit:cover;border-radius:${Math.min(30, theme.round)}px}
.cut img{filter:drop-shadow(0 26px 22px rgba(0,0,0,.32))}
.rays{position:absolute;left:-760px;top:-420px;width:2600px;height:2600px;background:repeating-conic-gradient(rgba(255,255,255,.26) 0 7.5deg,transparent 7.5deg 15deg)}
.feat{display:flex;align-items:center;gap:24px;background:rgba(18,14,10,.82);color:#fff;border-radius:28px;padding:20px 40px 12px 24px;font-size:74px;line-height:1.25;white-space:nowrap;width:max-content}
.tick{flex:none;width:76px;height:76px;margin-top:-8px;border-radius:50%;background:${theme.key};display:grid;place-items:center}
.tag{background:${theme.hot};color:#fff;border-radius:30px;padding:22px 42px 10px;font-size:112px;line-height:1.15;box-shadow:0 18px 40px rgba(0,0,0,.35)}
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${f3(r.total)}" data-width="1080" data-height="1920" data-fps="30">
<div class="full zoomed" id="vw" style="z-index:1"><video class="vid" id="clip" src="assets/clip.mp4" muted playsinline data-start="0" data-duration="${f3(r.clipLength)}" data-track-index="0"></video></div>
<div class="full" style="z-index:1;background:linear-gradient(180deg,rgba(10,8,6,.55) 0,rgba(10,8,6,0) 38%,rgba(10,8,6,0) 56%,rgba(10,8,6,.78) 92%)"></div>
<div id="heads" class="full" style="z-index:2"></div>
${mattes}
<div id="front" class="full" style="z-index:4"></div>
<div id="cards" class="full" style="z-index:6"></div>
<div id="caps"></div>
<audio id="mix" src="assets/mix.m4a" data-start="0" data-duration="${f3(r.total)}" data-track-index="1" data-volume="1"></audio>
</div>
<script>
const R=${data};
(${scene.toString()})(R);
</script></body></html>`;
}

/* This function runs inside the page. */
function scene(R) {
  const gsap = /** @type {any} */ (window).gsap;
  const T = R.theme;
  const tl = gsap.timeline({ paused: true });
  const $ = (q) => /** @type {HTMLElement} */ (document.querySelector(q));
  const el = (tag, cls, css, text, kids) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    for (const k of kids || []) e.appendChild(k);
    return e;
  };
  const fit = (e, w, max) => {
    e.style.fontSize = `${max}px`;
    const s = el(
      'span',
      '',
      'position:absolute;visibility:hidden;white-space:nowrap;font:inherit',
      e.textContent,
    );
    e.appendChild(s);
    const k = Math.min(1, w / s.offsetWidth);
    s.remove();
    const size = Math.floor(max * k);
    e.style.fontSize = `${size}px`;
    return size;
  };
  /** Break a long name in two so it can stay large. */
  const halves = (t) => {
    const w = t.split(/\s+/);
    if (w.length < 2 || t.length < 9) return [t];
    let best = 1;
    let gap = 1e9;
    for (let i = 1; i < w.length; i++) {
      const d = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length);
      if (d < gap) [best, gap] = [i, d];
    }
    return [w.slice(0, best).join(' '), w.slice(best).join(' ')];
  };
  const ctx = document.createElement('canvas').getContext('2d');
  void ctx;
  const photo = (i, x, y, w, h, tilt) => {
    const p = R.photos[(i || 0) % R.photos.length];
    const k = Math.min(w / p.w, h / p.h);
    const pw = p.w * k;
    const ph = p.h * k;
    const img = el('img');
    img.src = `assets/${p.src}`;
    const d = el(
      'div',
      `photo ${p.cut ? 'cut' : 'framed'}`,
      `left:${x + (w - pw) / 2}px;top:${y + (h - ph) / 2}px;width:${pw}px;height:${ph}px`,
      null,
      [img],
    );
    d.dataset.tilt = p.cut ? tilt : tilt / 2;
    return d;
  };
  const show = (e, a, b) =>
    tl
      .set(e, { autoAlpha: 0 }, 0)
      .set(e, { autoAlpha: 1 }, Math.max(0.001, a))
      .set(e, { autoAlpha: 0 }, b);
  const dur = (d) => d * T.t;
  const price = R.price ? `₹${R.price.toLocaleString('en-IN')}` : '';
  const rays = () => (T.rays ? [el('div', 'rays')] : []);

  // Slow push in, with a small jump at each change of scene, so one phone shot feels like several.
  const flat = R.scenes.filter((s) => !['product', 'range', 'end'].includes(s.type));
  flat.forEach((s, i) => {
    const z = i % 2 ? 1.1 : 1.02;
    tl.fromTo(
      '.zoomed',
      { scale: z, transformOrigin: '50% 38%' },
      {
        scale: z + 0.05,
        duration: Math.max(0.1, s.end - s.start),
        ease: 'none',
        immediateRender: i === 0,
      },
      s.start,
    );
  });

  const headline = (s, i, small, big, count) => {
    const h = R.heads[i] || { mode: 'top', y: 200 };
    if (h.mode === 'tag') {
      const t = el(
        'div',
        'abs tag',
        'right:60px;top:230px;transform-origin:80% 50%',
        `${small ? `${small} ` : ''}${big.join(' ')}`,
      );
      $('#front').appendChild(t);
      const width = t.offsetWidth;
      if (width > 900) t.style.fontSize = `${(112 * 900) / width}px`;
      show(t, s.start, s.end);
      tl.fromTo(
        t,
        { scale: 0, rotation: 14 },
        { scale: 1, rotation: 4, duration: dur(0.5), ease: T.pop },
        s.start + 0.1,
      );
      return;
    }
    const box = el('div', 'abs', `left:0;top:${h.y}px;width:1080px;text-align:center`);
    (h.mode === 'behind' ? $('#heads') : $('#front')).appendChild(box);
    const items = [];
    if (small) {
      const p = el('div', '', 'margin-bottom:2px', null, [el('span', 'pill', '', small)]);
      box.appendChild(p);
      const sp = /** @type {HTMLElement} */ (p.firstChild);
      if (sp.offsetWidth > 960) sp.style.fontSize = `${(52 * 960) / sp.offsetWidth}px`;
      items.push(p);
    }
    let sum = 0;
    big.forEach((b, n) => {
      const e = el(
        'div',
        'h over',
        `position:relative;letter-spacing:${/[a-z]/i.test(b) ? '-.02em' : '0'}`,
        b,
      );
      if (n === big.length - 1) e.style.color = T.key;
      box.appendChild(e);
      sum += fit(e, 1000, (big.length > 1 ? 250 : 330) * T.scale);
      items.push(e);
    });
    show(box, s.start, s.end);
    tl.fromTo(
      items,
      { y: 130, autoAlpha: 0, scale: 0.8 },
      { y: 0, autoAlpha: 1, scale: 1, duration: dur(0.5), stagger: 0.1, ease: T.pop },
      s.start + 0.12,
    );
    if (count) {
      const n = { v: 0 };
      const e = items.at(-1);
      tl.fromTo(
        n,
        { v: 0 },
        {
          v: R.price,
          duration: 0.8,
          ease: 'power2.out',
          onUpdate: () => (e.textContent = `₹${Math.round(n.v).toLocaleString('en-IN')}`),
        },
        s.start + 0.2,
      );
      tl.to(
        e,
        { scale: 1.08, duration: 0.13, yoyo: true, repeat: 1, ease: 'power2.out' },
        s.start + 1.05,
      );
    }
  };

  R.scenes.forEach((s, i) => {
    const at = s.start;
    if (s.type === 'opening') headline(s, i, R.shop.name, halves(R.product || R.shop.name), false);
    if (s.type === 'price') headline(s, i, R.words.only, [price], true);
    if (s.type === 'features') {
      const box = el('div', 'abs', 'left:60px;bottom:760px;display:grid;gap:22px');
      R.features.forEach((f, n) => {
        const t = el('i', 'tick');
        t.innerHTML =
          '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#17120D" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13l5 5L20 7"/></svg>';
        const row = el('div', 'feat', '', null, [t, el('span', '', '', f)]);
        box.appendChild(row);
        tl.fromTo(
          row,
          { x: -1000 },
          { x: 0, duration: dur(0.45), ease: T.pop },
          at + 0.15 + n * Math.min(0.6, (s.end - at) / 5),
        );
      });
      $('#front').appendChild(box);
      for (const row of /** @type {any} */ (box.children))
        if (row.offsetWidth > 940) row.style.fontSize = `${(74 * 940) / row.offsetWidth}px`;
      show(box, at, s.end);
    }
    if (s.type === 'product') {
      const c = el('div', 'full', `background:${T.a}`, null, rays());
      const names = halves(R.product);
      let y = 235;
      names.forEach((n, k) => {
        const e = el(
          'div',
          'abs h',
          `top:${y}px;color:${k === 0 && names.length > 1 && T.rays ? T.paper : T.aInk}`,
          n,
        );
        c.appendChild(e);
        $('#cards').appendChild(c);
        y += fit(e, 980, (names.length > 1 ? 280 : 320) * T.scale) * 1.1;
        tl.fromTo(
          e,
          { y: 150, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: dur(0.42), ease: T.pop },
          at + 0.15 + k * 0.1,
        );
      });
      const p = photo(s.photos?.[0], 70, y - 10, 940, 1390 - y);
      c.appendChild(p);
      tl.fromTo(
        p,
        { x: 1100, rotation: 20 },
        { x: 0, rotation: T.rays ? -6 : 0, duration: dur(0.65), ease: T.pop },
        at + 0.1,
      );
      tl.to(p, { scale: 1.05, duration: Math.max(0.3, s.end - at - 0.8), ease: 'none' }, at + 0.8);
      if (T.rays)
        tl.fromTo(
          c.firstChild,
          { rotation: 0 },
          { rotation: 14, duration: s.end - at, ease: 'none' },
          at,
        );
      show(c, at, s.end);
      if (T.rays)
        tl.fromTo(
          c,
          { clipPath: 'circle(0px at 540px 960px)' },
          { clipPath: 'circle(1200px at 540px 960px)', duration: 0.38, ease: 'power2.in' },
          at,
        );
      else
        tl.fromTo(
          c,
          { yPercent: 100 },
          { yPercent: 0, duration: dur(0.45), ease: 'power4.out' },
          at,
        );
    }
    if (s.type === 'range') {
      const c = el('div', 'full');
      $('#cards').appendChild(c);
      const list = s.photos;
      const h = [520, 400, 1000];
      const tops = list.length === 2 ? [0, 760] : [0, 520, 920];
      const hs = list.length === 2 ? [760, 1160] : h;
      list.forEach((n, k) => {
        const b = el(
          'div',
          'abs',
          `left:0;width:1080px;top:${tops[k]}px;height:${hs[k]}px;background:${T.bands[list.length === 2 && k ? 2 : k]};overflow:hidden`,
        );
        const room = list.length === 2 ? [520, 540][k] : 340;
        const p = photo(n, 190, k === 0 ? hs[0] - room - 24 : 24, 700, room);
        b.appendChild(p);
        c.appendChild(b);
        tl.fromTo(
          b,
          { xPercent: k % 2 ? -100 : 100 },
          { xPercent: 0, duration: dur(0.4), ease: 'power4.out' },
          at + k * 0.11,
        );
        tl.fromTo(
          p,
          { x: k % 2 ? -600 : 600 },
          { x: 0, duration: dur(0.6), ease: T.pop },
          at + 0.15 + k * 0.13,
        );
      });
      show(c, at, s.end);
    }
    if (s.type === 'end') {
      const c = el('div', 'full', `background:${T.ink}`);
      $('#cards').appendChild(c);
      const low = el('div', 'abs', `left:0;top:1080px;width:1080px;height:840px;background:${T.a}`);
      c.appendChild(low);
      const cta = el('div', 'abs h', `top:235px;color:${T.paper}`, R.words.call);
      c.appendChild(cta);
      fit(cta, 960, 190 * T.scale);
      const pops = [];
      if (R.photos.length) {
        const p = photo(0, 130, 510, 820, 590);
        c.appendChild(p);
        tl.fromTo(
          p,
          { x: -1100, rotation: -16 },
          { x: 0, rotation: T.rays ? -5 : 0, duration: dur(0.6), ease: T.pop },
          at + 0.15,
        );
      }
      let y = 1150;
      if (R.shop.logo) {
        const l = el(
          'img',
          'abs',
          `left:455px;top:${y - 20}px;width:170px;height:170px;object-fit:contain`,
        );
        /** @type {any} */ (l).src = `assets/${R.shop.logo}`;
        c.appendChild(l);
        pops.push(l);
        y += 165;
      }
      // A long shop name takes two lines instead of shrinking until nobody can read it.
      const names = R.shop.name.length > 20 ? halves(R.shop.name) : [R.shop.name];
      for (const part of names) {
        const name = el('div', 'abs h', `top:${y}px;color:${T.aInk}`, part);
        c.appendChild(name);
        y += fit(name, 960, (names.length > 1 ? 112 : 150) * T.scale) * 1.12;
        pops.push(name);
      }
      if (R.shop.place) {
        const p = el(
          'div',
          'abs',
          `left:60px;width:960px;top:${y}px;text-align:center;font-size:58px;font-weight:600;line-height:1.25;color:${T.aInk};white-space:nowrap;overflow:hidden`,
          R.shop.place,
        );
        c.appendChild(p);
        pops.push(p);
        y += 84;
      }
      if (R.shop.phone) {
        const p = el('div', 'abs', `left:0;width:1080px;top:${y + 12}px;text-align:center`, null, [
          el(
            'span',
            '',
            `display:inline-block;background:${T.ink};color:${T.paper};border-radius:60px;font-size:64px;padding:26px 52px 16px;line-height:1.15`,
            `WhatsApp ${R.shop.phone}`,
          ),
        ]);
        c.appendChild(p);
        pops.push(p);
        tl.to(
          p,
          { scale: 1.05, duration: 0.35, yoyo: true, repeat: 3, ease: 'sine.inOut' },
          at + 1.2,
        );
      }
      show(c, at, R.total + 1);
      tl.fromTo(c, { yPercent: 100 }, { yPercent: 0, duration: 0.45, ease: 'power4.out' }, at);
      tl.fromTo(
        cta,
        { scale: 0.6, autoAlpha: 0 },
        { scale: 1, autoAlpha: 1, duration: dur(0.45), ease: T.pop },
        at + 0.1,
      );
      tl.fromTo(
        pops,
        { y: 80, autoAlpha: 0 },
        { y: 0, autoAlpha: 1, duration: dur(0.4), stagger: 0.09, ease: 'power3.out' },
        at + 0.3,
      );
    }
  });

  const endAt = R.scenes.at(-1).start;
  R.captions.forEach((c) => {
    if (c.s >= endAt - 0.05) return;
    const box = el('div', 'cap');
    c.w.forEach((w) => {
      const e = el('span', w.k ? 'k' : '', '', w.t);
      box.append(e, ' ');
      tl.fromTo(
        e,
        { opacity: 0, y: 26, scale: 0.86 },
        { opacity: 1, y: 0, scale: 1, duration: 0.14, ease: 'back.out(2)' },
        Math.max(c.s, w.s - 0.04),
      );
    });
    $('#caps').appendChild(box);
    show(box, c.s - 0.04, Math.min(c.e, endAt));
  });
  if (R.watermark)
    $('#root').appendChild(
      el(
        'div',
        'abs',
        'z-index:9;left:0;width:1080px;bottom:330px;text-align:center;font-size:34px;font-weight:600;color:#fff;text-shadow:0 0 6px #000,0 0 14px rgba(0,0,0,.8)',
        R.words.make,
      ),
    );
  /** @type {any} */ (window).__timelines = { main: tl };
  tl.seek(0);
}
