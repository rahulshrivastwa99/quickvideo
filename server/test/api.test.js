// @ts-check
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { start } from './env.js';

/** @type {Awaited<ReturnType<typeof start>>} */
let t;
let jobs;
before(async () => {
  t = await start();
  jobs = await import('../src/jobs.js');
});
after(() => t.stop());

let n = 0;
const phone = () => `98${String(76500000 + n++)}`;
const shopFor = async (token) =>
  (await t.call('POST', '/v1/shops', { token, body: { name: 'शर्मा शू हाउस' } })).body.id;
const newReel = (shopId, more = {}) => ({
  clientKey: `reel-key-${n++}`,
  shopId,
  script: 'ये देखिए नया स्नीकर। दाम सिर्फ़ ₹999',
  files: [{ kind: 'clip', mime: 'video/mp4', size: 5 }],
  ...more,
});
/** Puts a reel straight into the state where the shopkeeper can press Make. */
const checked = async (token, shopId) => {
  const { body } = await t.call('POST', '/v1/reels', { token, body: newReel(shopId) });
  await t.q('update media set uploaded = true where reel_id = $1', [body.id]);
  await t.q("update reels set status = 'needs_check', transcript = $2 where id = $1", [
    body.id,
    { text: 'x', words: [], speech: [[0, 1]], duration: 5 },
  ]);
  return body.id;
};
const credits = async (token) => (await t.call('GET', '/v1/me', { token })).body.user.credits;

test('phone numbers are cleaned and wrong ones refused', async () => {
  for (const p of ['12345', '5876500000', 'abc'])
    assert.equal((await t.call('POST', '/v1/auth/otp', { body: { phone: p } })).status, 400);
  const p = phone();
  const { body } = await t.call('POST', '/v1/auth/otp', { body: { phone: `+91 ${p}` } });
  assert.match(body.devCode, /^\d{6}$/);
  const v = await t.call('POST', '/v1/auth/verify', {
    body: { phone: `0${p}`, code: body.devCode },
  });
  assert.equal(v.body.isNew, true);
  assert.equal(await credits(v.body.accessToken), 1);
});

test('a code works once, and five wrong tries lock it even when sent together', async () => {
  const p = phone();
  const { devCode } = (await t.call('POST', '/v1/auth/otp', { body: { phone: p } })).body;
  const wrong = devCode === '000000' ? '111111' : '000000';
  await Promise.all(
    Array.from({ length: 5 }, () =>
      t.call('POST', '/v1/auth/verify', { body: { phone: p, code: wrong } }),
    ),
  );
  assert.equal(
    (await t.call('POST', '/v1/auth/verify', { body: { phone: p, code: devCode } })).status,
    400,
  );
  assert.equal((await t.call('POST', '/v1/auth/otp', { body: { phone: p } })).status, 429);
  const p2 = phone();
  const c2 = (await t.call('POST', '/v1/auth/otp', { body: { phone: p2 } })).body.devCode;
  const both = await Promise.all(
    [1, 2].map(() => t.call('POST', '/v1/auth/verify', { body: { phone: p2, code: c2 } })),
  );
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400]);
});

test('sign-in renews itself, and a copied old token ends the session', async () => {
  const s = await t.login(phone());
  const a = await t.call('POST', '/v1/auth/refresh', { body: { refreshToken: s.refreshToken } });
  assert.equal(a.status, 200);
  // The phone lost the reply and tries once more with the old token.
  const b = await t.call('POST', '/v1/auth/refresh', { body: { refreshToken: s.refreshToken } });
  assert.equal(b.status, 200);
  await t.q("update sessions set rotated_at = now() - interval '5 minutes'");
  assert.equal(
    (await t.call('POST', '/v1/auth/refresh', { body: { refreshToken: s.refreshToken } })).status,
    401,
  );
  assert.equal((await t.call('GET', '/v1/me', { token: b.body.accessToken })).status, 401);
});

test('signing out stops the session at once', async () => {
  const s = await t.login(phone());
  await t.call('POST', '/v1/auth/logout', { body: { refreshToken: s.refreshToken } });
  assert.equal((await t.call('GET', '/v1/me', { token: s.accessToken })).status, 401);
});

test('nobody can see or change what belongs to someone else', async () => {
  const a = await t.login(phone());
  const b = await t.login(phone());
  const shop = await shopFor(a.accessToken);
  const id = await checked(a.accessToken, shop);
  const token = b.accessToken;
  for (const [m, u, body] of /** @type {[string, string, any][]} */ ([
    ['GET', `/v1/reels/${id}`, undefined],
    ['PATCH', `/v1/reels/${id}`, { music: false }],
    ['POST', `/v1/reels/${id}/start`, {}],
    ['POST', `/v1/reels/${id}/render`, { renderKey: 'steal-1234' }],
    ['GET', `/v1/reels/${id}/download`, undefined],
    ['DELETE', `/v1/reels/${id}`, undefined],
    ['PUT', `/v1/shops/${shop}`, { name: 'x' }],
    ['DELETE', `/v1/shops/${shop}`, undefined],
  ]))
    assert.equal((await t.call(m, u, { token, body })).status, 404, `${m} ${u}`);
  assert.equal((await t.call('POST', '/v1/reels', { token, body: newReel(shop) })).status, 400);
  assert.equal((await t.call('GET', '/v1/reels', { token })).body.reels.length, 0);
  assert.equal((await t.call('GET', `/v1/reels/${id}`)).status, 401);
});

test('the same reel sent twice is made once', async () => {
  const { accessToken: token } = await t.login(phone());
  const body = newReel(await shopFor(token));
  const all = await Promise.all([1, 2, 3].map(() => t.call('POST', '/v1/reels', { token, body })));
  assert.equal(new Set(all.map((r) => r.body.id)).size, 1);
  assert.equal(all[0].body.uploads.length, 1);
});

test('upload, start, and only the right size counts', async () => {
  const { accessToken: token } = await t.login(phone());
  const { body: r } = await t.call('POST', '/v1/reels', {
    token,
    body: newReel(await shopFor(token)),
  });
  assert.equal((await t.call('POST', `/v1/reels/${r.id}/start`, { token })).status, 409);
  const url = r.uploads[0].url.replace('http://localhost:4999', '');
  const put = (u, payload) =>
    t.app.inject({ method: 'PUT', url: u, payload, headers: { 'content-type': 'video/mp4' } });
  assert.equal((await put(url.replace('size=5', 'size=9999'), 'hello')).statusCode, 403);
  assert.equal((await put(url.replace('/raw/', '/logo/'), 'hello')).statusCode, 403);
  assert.equal((await put(url, 'hello world')).statusCode, 413);
  assert.equal((await put(url, 'hel')).statusCode, 400);
  assert.equal((await put(url, 'hello')).statusCode, 204);
  const s = await t.call('POST', `/v1/reels/${r.id}/start`, { token });
  assert.equal(s.body.status, 'analysing');
  assert.equal(
    (await t.call('POST', `/v1/reels/${r.id}/start`, { token })).body.status,
    'analysing',
  );
  assert.ok(await t.queues.analyse.getJob(`analyse-${r.id}`));
});

test('one press is one credit, a failure gives it back, changes are free', async () => {
  const { accessToken: token } = await t.login(phone());
  const id = await checked(token, await shopFor(token));
  const press = (renderKey) =>
    t.call('POST', `/v1/reels/${id}/render`, { token, body: { renderKey } });
  const both = await Promise.all([press('press-0001'), press('press-0001')]);
  assert.deepEqual(
    both.map((r) => r.status),
    [200, 200],
  );
  assert.equal(await credits(token), 0);
  assert.equal((await press('press-0002')).status, 409);

  const job = { data: { reelId: id, renderKey: 'press-0001' } };
  await jobs.gaveUp(job, new Error('boom'));
  await jobs.gaveUp(job, new Error('boom'));
  assert.equal(await credits(token), 1);
  assert.equal((await t.call('GET', `/v1/reels/${id}`, { token })).body.errorCode, 'server');

  await press('press-0003');
  assert.equal(await credits(token), 0);
  const ready = () =>
    t.q("update reels set status = 'ready', renders = renders + 1 where id = $1", [id]);
  await ready();
  for (const k of ['press-0004', 'press-0005']) {
    assert.equal((await press(k)).status, 200);
    await ready();
  }
  const out = await press('press-0006');
  assert.equal(out.status, 402);
  assert.equal(out.body.error.code, 'no_credits');
  assert.equal((await t.call('GET', `/v1/reels/${id}`, { token })).body.status, 'ready');
});

test('buying adds credits once', async () => {
  const { accessToken: token } = await t.login(phone());
  const { packs } = (await t.call('GET', '/v1/packs', { token })).body;
  const body = { packId: packs[0].id, transactionId: `buy-${Date.now()}` };
  await Promise.all([1, 2].map(() => t.call('POST', '/v1/purchases', { token, body })));
  assert.equal(await credits(token), 1 + packs[0].credits);
});

test('deleting the account removes everything', async () => {
  const p = phone();
  const { accessToken: token } = await t.login(p);
  await checked(token, await shopFor(token));
  assert.equal((await t.call('DELETE', '/v1/me', { token })).status, 200);
  assert.equal((await t.call('GET', '/v1/me', { token })).status, 401);
  assert.equal((await t.q('select 1 from users where phone = $1', [`+91${p}`])).length, 0);
});

test('stuck reels are given up and refunded', async () => {
  const { accessToken: token } = await t.login(phone());
  const id = await checked(token, await shopFor(token));
  await t.call('POST', `/v1/reels/${id}/render`, { token, body: { renderKey: 'stuck-0001' } });
  await t.q("update reels set updated_at = now() - interval '1 hour' where id = $1", [id]);
  await jobs.sweep();
  assert.equal(await credits(token), 1);
  await jobs.clean();
});

test('admin: only the right login gets in, and it controls customers and prices', async () => {
  const bad = { email: 'boss@example.com', password: 'wrong' };
  assert.equal((await t.call('POST', '/admin/api/login', { body: bad })).status, 401);
  assert.equal((await t.call('GET', '/admin/api/customers')).status, 401);
  const inn = await t.call('POST', '/admin/api/login', {
    body: { email: 'Boss@example.com', password: 'correct-horse-battery' },
  });
  const set = String(inn.headers['set-cookie']);
  assert.match(set, /HttpOnly; SameSite=Strict/);
  const cookie = set.split(';')[0];
  const admin = (m, u, body, headers) => t.call(m, `/admin/api${u}`, { body, cookie, headers });
  assert.equal(
    (await admin('POST', '/customers', { phone: phone() }, { origin: 'https://evil.example' }))
      .status,
    403,
  );

  const user = await t.login(phone());
  const token = user.accessToken;
  assert.equal((await t.call('GET', '/admin/api/customers', { token })).status, 401);
  const { id } = (await t.call('GET', '/v1/me', { token })).body.user;
  const give = { amount: 7, note: 'gift', key: 'gift-00001' };
  await admin('POST', `/customers/${id}/credits`, give);
  await admin('POST', `/customers/${id}/credits`, give);
  assert.equal(await credits(token), 8);
  assert.equal(
    (await admin('POST', `/customers/${id}/credits`, { ...give, amount: -50, key: 'take-00001' }))
      .status,
    402,
  );

  await admin('PATCH', `/customers/${id}`, { features: { maxShops: 3, templates: ['saaf'] } });
  const me = (await t.call('GET', '/v1/me', { token })).body.features;
  assert.equal(me.maxShops, 3);
  assert.equal(me.maxPhotos, 6);
  const shop = await shopFor(token);
  assert.equal((await t.call('POST', '/v1/reels', { token, body: newReel(shop) })).status, 403);
  assert.equal(
    (await admin('PATCH', `/customers/${id}`, { features: { maxShops: 999 } })).status,
    400,
  );

  const { packs } = (await admin('GET', '/packs')).body;
  const { id: packId, ...pack } = packs[0];
  await admin('PUT', `/packs/${packId}`, { ...pack, priceInr: 555 });
  assert.equal((await t.call('GET', '/v1/packs', { token })).body.packs[0].priceInr, 555);
  await admin('PUT', `/packs/${packId}`, pack);

  for (const u of [
    '/overview',
    `/customers/${id}`,
    '/customers?q=98',
    '/reels?status=failed',
    '/settings',
    '/audit',
  ])
    assert.equal((await admin('GET', u)).status, 200, u);

  await admin('PATCH', `/customers/${id}`, { status: 'suspended' });
  assert.equal((await t.call('GET', '/v1/me', { token })).status, 401);
  assert.equal(
    (await t.call('POST', '/v1/auth/refresh', { body: { refreshToken: user.refreshToken } }))
      .status,
    401,
  );
});
