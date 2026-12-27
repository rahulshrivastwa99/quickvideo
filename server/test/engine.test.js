// @ts-check
import './env.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { findPrice, grounded, spokenLang } = await import('../src/engine/text.js');
const { captionWords, makeCuts, makeLines, makeScenes, remap, spreadScript } =
  await import('../src/engine/plan.js');
const { compose } = await import('../src/engine/compose.js');
const { byRules } = await import('../src/providers/understand.js');

test('reads prices, and never mistakes other numbers for a price', () => {
  const cases = /** @type {[string, number | null][]} */ ([
    ['दाम सिर्फ़ ₹999', 999],
    ['दाम सिर्फ़ नौ सौ निन्यानवे रुपये', 999],
    ['ढाई हज़ार रुपये', 2500],
    ['डेढ़ सौ रुपये', 150],
    ['साढ़े तीन सौ रुपये', 350],
    ['सवा सौ रुपये', 125],
    ['पौने दो सौ रुपये', 175],
    ['only 1,499 rupees', 1499],
    ['तीन रंग मिलेंगे', null],
    ['पंद्रह सेकंड में', null],
    ['call 9876543210', null],
  ]);
  for (const [t, p] of cases) assert.equal(findPrice(t), p, t);
});

test('AI answers need words that were really said', () => {
  assert.equal(grounded('नया स्नीकर', 'ये हमारा नया स्नीकर है'), true);
  assert.equal(grounded('सोने की घड़ी', 'ये हमारा नया स्नीकर है'), false);
  assert.equal(grounded('799', 'दाम 999'), false);
});

test('words on the reel follow the spoken language', () => {
  assert.equal(spokenLang('ये हमारा new sneaker है', 'en'), 'hi');
  assert.equal(spokenLang('This is our new sneaker', 'hi'), 'en');
  assert.equal(spokenLang('', 'en'), 'en');
});

test('built-in rules find the product', () => {
  const r = byRules('नमस्ते। ये देखिए, हमारा नया स्नीकर। हल्का है। दाम सिर्फ़ ₹999।');
  assert.equal(r.product, 'नया स्नीकर');
  assert.equal(r.price, 999);
  assert.deepEqual(r.features, ['हल्का']);
});

test('cuts the silence and keeps scenes in order', () => {
  /** @type {[number, number][]} */
  const speech = [
    [1, 4],
    [6, 9],
    [11, 14],
  ];
  const script =
    'नमस्ते शर्मा शू हाउस में आपका स्वागत है। ये देखिए हमारा नया स्नीकर। दाम सिर्फ़ ₹999। आज ही दुकान पर आइए।';
  const cuts = makeCuts(speech, 15);
  const { words, length } = remap(spreadScript(script, speech), cuts);
  assert.ok(length < 10.5 && length > 8.5);
  assert.equal(words.length, script.split(' ').length);
  words.forEach((w, i) => assert.ok(i === 0 || w.s >= words[i - 1].s - 0.001));
  const { scenes, total } = makeScenes(
    makeLines(words),
    length,
    { product: 'नया स्नीकर', price: 999, features: [] },
    2,
  );
  assert.deepEqual(
    scenes.map((s) => s.type),
    ['opening', 'product', 'price', 'end'],
  );
  scenes.forEach((s, i) => assert.equal(s.end, scenes[i + 1]?.start ?? total));
});

test('a reel works even when nothing was understood', () => {
  const { scenes, total } = makeScenes([], 8, { product: '', price: null, features: [] }, 0);
  assert.equal(scenes[0].type, 'opening');
  assert.equal(scenes.at(-1)?.type, 'end');
  assert.ok(total > 8);
});

test('changed caption text keeps its timing', () => {
  const words = [
    { t: 'एक', s: 0, e: 1 },
    { t: 'दो', s: 1, e: 2 },
  ];
  const tr = { text: 'एक दो', words, speech: [[0, 2]] };
  assert.deepEqual(
    captionWords(tr, 'एक तीन').map((w) => [w.t, w.s]),
    [
      ['एक', 0],
      ['तीन', 1],
    ],
  );
  const more = captionWords(tr, 'एक दो तीन चार');
  assert.equal(more.length, 4);
  assert.ok(more[3].e <= 2.001);
});

test('shop text can never become page code', () => {
  const evil = '</script><script>alert(1)</script>';
  const html = compose({
    template: 'bazaar',
    lang: 'hi',
    shop: { name: evil, place: evil, phone: '' },
    product: evil,
    price: 1,
    features: [evil],
    scenes: [{ type: 'opening', start: 0, end: 3 }],
    total: 3,
    clipLength: 3,
    captions: [{ s: 0, e: 1, w: [{ t: evil, s: 0, k: false }] }],
    photos: [],
    heads: {},
    watermark: false,
  });
  assert.ok(!html.includes('<script>alert'));
});
