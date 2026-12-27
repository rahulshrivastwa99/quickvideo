const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

/** Loads a small module of the app that has no imports. */
const load = (file, names) => {
  const code = readFileSync(path.join(__dirname, '../src/lib', file), 'utf8').replace(
    /^export /gm,
    '',
  );
  return new Function(`${code}; return { ${names} };`)();
};
const { words, say, writeLines } = load('words.js', 'words, say, writeLines');
const { older } = load('versions.js', 'older');

test('Hindi and English have the same words and the same blanks', () => {
  assert.deepEqual(Object.keys(words.hi).sort(), Object.keys(words.en).sort());
  const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort();
  for (const k of Object.keys(words.hi))
    assert.deepEqual(blanks(words.hi[k]), blanks(words.en[k]), k);
  assert.equal(say('en', 'creditsN', { n: 3 }), '3 credits');
  assert.equal(say('en', 'creditsN', { n: 1 }), '1 credit');
});

test('lines to read leave out what was not filled in', () => {
  const full = writeLines('hi', {
    shop: 'शर्मा',
    product: 'जूता',
    price: '999',
    points: ['हल्का', '', ''],
  });
  assert.match(full, /₹999/);
  const bare = writeLines('hi', { shop: 'शर्मा', product: 'जूता', price: '', points: ['', '', ''] });
  assert.ok(!/₹|undefined|false/.test(bare));
});

test('old versions are found', () => {
  assert.equal(older('0.9.0', '0.10.0'), true);
  assert.equal(older('1.0.0', '1.0.0'), false);
  assert.equal(older('2.0', '1.9.9'), false);
});

test('the build keeps camera and microphone, and store builds refuse plain http', () => {
  const read = (variant) => {
    process.env.APP_VARIANT = variant;
    delete require.cache[require.resolve('../app.config.js')];
    return require('../app.config.js');
  };
  const c = read('production');
  const plugin = (name) => c.plugins.find((p) => p[0] === name)[1];
  for (const p of ['expo-camera', 'expo-image-picker']) {
    assert.ok(plugin(p).cameraPermission);
    assert.ok(plugin(p).microphonePermission);
  }
  assert.ok(!c.android.blockedPermissions.some((x) => /CAMERA|RECORD_AUDIO/.test(x)));
  assert.equal(plugin('expo-build-properties').android.usesCleartextTraffic, false);
  assert.equal(c.extra.canChangeServer, false);
  assert.equal(read('preview').extra.canChangeServer, true);
  // The stores do not allow our payment page, so a store build must not have it by accident.
  assert.equal(read('production').extra.canPay, false);
});

const { clock, niceNumber, perReel, bestPack, toFirst, togglePoint } = load(
  'format.js',
  'clock, niceNumber, perReel, bestPack, toFirst, togglePoint',
);

test('time and phone numbers are easy to read', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(9.9), '0:09');
  assert.equal(clock(75), '1:15');
  assert.equal(niceNumber('+919876543210'), '+91 98765 43210');
  assert.equal(niceNumber('12345'), '12345');
  assert.equal(niceNumber(null), '');
});

test('the best pack is the one where a reel costs least, and only when it really does', () => {
  const small = { id: 'a', credits: 5, priceInr: 499 };
  const big = { id: 'b', credits: 30, priceInr: 2499 };
  assert.equal(perReel(big), 83);
  assert.equal(bestPack([small, big]), 'b');
  assert.equal(bestPack([small, { ...small, id: 'c' }]), null);
  assert.equal(bestPack([small]), null);
  assert.equal(bestPack(undefined), null);
});

test('a photo can be moved to the front without losing any', () => {
  assert.deepEqual(toFirst(['a', 'b', 'c'], 'c'), ['c', 'a', 'b']);
});

test('tapping a good point adds it, tapping again removes it, and three is the most', () => {
  assert.deepEqual(togglePoint(['', '', ''], 'Light'), ['Light', '', '']);
  assert.deepEqual(togglePoint(['Light', 'Soft', ''], 'Light'), ['Soft', '', '']);
  const full = ['a', 'b', 'c'];
  assert.equal(togglePoint(full, 'd'), full);
});

test('every ready-made good point fits the field, in both languages', () => {
  const { POINTS } = load('words.js', 'POINTS');
  assert.equal(POINTS.hi.length, POINTS.en.length);
  for (const p of [...POINTS.hi, ...POINTS.en]) assert.ok(p.length <= 28, p);
});
