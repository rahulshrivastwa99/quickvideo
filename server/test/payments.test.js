// @ts-check
// Money: every way a payment can go wrong, against the Razorpay stand-in.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { start } from './env.js';

/** @type {Awaited<ReturnType<typeof start>>} */
let t;
let pay;
let rz;
let cookie;
before(async () => {
  t = await start();
  pay = await import('../src/payments.js');
  rz = await import('../src/providers/razorpay.js');
  const r = await t.call('POST', '/admin/api/login', {
    body: { email: 'boss@example.com', password: 'correct-horse-battery' },
  });
  cookie = String(r.headers['set-cookie']).split(';')[0];
});
beforeEach(() => t.redis.del('standin:down', 'standin:refuse', 'standin:slow', 'standin:refunds'));
after(() => t.stop());

let n = 0;
const someone = async () => {
  const { accessToken: token } = await t.login(`97${String(76500000 + n++)}`);
  const { user } = (await t.call('GET', '/v1/me', { token })).body;
  const { packs } = (await t.call('GET', '/v1/packs', { token })).body;
  const pack = packs[0];
  const body = { packId: pack.id, priceInr: pack.priceInr, credits: pack.credits };
  const credits = async () => (await t.call('GET', '/v1/me', { token })).body.user.credits;
  const buy = async (more) => t.call('POST', '/v1/payments', { token, body: { ...body, ...more } });
  const look = async (id) => (await t.call('GET', `/v1/payments/${id}`, { token })).body;
  return { token, user, pack, credits, buy, look };
};
const row = async (id) => (await t.q('select * from payments where id = $1', [id]))[0];
const atBank = async (id, result = 'captured', more = {}) =>
  (
    await t.call('POST', '/standin-razorpay/pay', {
      body: { order_id: (await row(id)).order_id, result, quiet: true, ...more },
    })
  ).body;
const webhook = (event, { secret = rz.keys.webhook, signature = '' } = {}) => {
  const payload = JSON.stringify(event);
  return t.app.inject({
    method: 'POST',
    url: '/v1/payments/webhook',
    payload,
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature':
        signature || createHmac('sha256', secret).update(payload).digest('hex'),
    },
  });
};
const news = async (id, event = 'payment.captured') => ({
  event,
  payload: { payment: { entity: { order_id: (await row(id)).order_id } } },
});
const admin = (m, u, body) => t.call(m, `/admin/api${u}`, { body, cookie });
const paid = async () => {
  const s = await someone();
  const { id } = (await s.buy()).body;
  await atBank(id);
  assert.equal((await s.look(id)).status, 'paid');
  return { ...s, id };
};
const done = (url, body) =>
  t.call('POST', url.replace(/^https?:\/\/[^/]+/, '').replace('?', '/done?'), { body });

test('a payment gives its credits once, however many messages come', async () => {
  const s = await someone();
  const { body: p } = await s.buy();
  const receipt = await atBank(p.id);
  const same = await webhook(await news(p.id)).then((r) => r.statusCode);
  assert.equal(same, 200);
  await Promise.all([
    ...Array.from({ length: 6 }, async () => webhook(await news(p.id))),
    ...Array.from({ length: 6 }, () => s.look(p.id)),
    ...Array.from({ length: 3 }, () => done(p.url, receipt)),
    pay.settle(p.id),
  ]);
  assert.equal(await s.credits(), 1 + s.pack.credits);
  const got = await t.q(
    "select amount from credit_entries where user_id = $1 and reason = 'bought'",
    [s.user.id],
  );
  assert.equal(got.length, 1);
});

test('all messages racing from the start still give credits once', async () => {
  const s = await someone();
  const { body: p } = await s.buy();
  await atBank(p.id, 'authorized');
  await Promise.all([
    ...Array.from({ length: 5 }, async () => webhook(await news(p.id, 'payment.authorized'))),
    ...Array.from({ length: 5 }, () => s.look(p.id)),
  ]);
  await pay.settle(p.id);
  assert.equal((await row(p.id)).status, 'paid');
  assert.equal(await s.credits(), 1 + s.pack.credits);
});

test('pressing Buy many times makes one order, and a paid order is not asked for again', async () => {
  const s = await someone();
  const all = await Promise.all([1, 2, 3, 4].map(() => s.buy()));
  assert.equal(new Set(all.map((r) => r.body.id)).size, 1);
  const { id } = all[0].body;
  await atBank(id);
  // The phone never heard about it and the shopkeeper presses Buy again.
  const again = (await s.buy()).body;
  assert.equal(again.id, id);
  assert.equal(again.status, 'paid');
  assert.equal(again.url, null);
  assert.equal(await s.credits(), 1 + s.pack.credits);
});

test('a second payment for the same order goes back by itself, once', async () => {
  const s = await paid();
  await atBank(s.id);
  await Promise.all([pay.settle(s.id), webhook(await news(s.id)), pay.settle(s.id)]);
  assert.equal(await s.credits(), 1 + s.pack.credits);
  assert.equal(await t.redis.get('standin:refunds'), '1');
  await pay.settle(s.id);
  const p = await row(s.id);
  assert.equal(p.status, 'paid');
  assert.equal(p.problem, '');
  assert.equal(
    (await t.q("select 1 from audit_log where action = 'payment_twice' and target = $1", [s.id]))
      .length,
    1,
  );
});

test('forged messages and receipts are refused', async () => {
  const s = await someone();
  const { body: p } = await s.buy();
  const event = await news(p.id);
  assert.equal((await webhook(event, { secret: 'guess' })).statusCode, 400);
  assert.equal((await webhook(event, { signature: 'zz' })).statusCode, 400);
  const fake = { razorpay_payment_id: 'pay_fake', razorpay_signature: 'ab'.repeat(32) };
  assert.equal((await done(p.url, fake)).status, 400);
  // A true receipt from another order.
  const other = await someone();
  const { body: o } = await other.buy();
  const receipt = await atBank(o.id);
  assert.equal((await done(p.url, receipt)).status, 400);
  // Even a correctly signed message gives nothing when Razorpay has no payment.
  assert.equal((await webhook(event)).statusCode, 200);
  assert.equal(await s.credits(), 1);
  assert.equal((await t.call('GET', `/v1/payments/${p.id}`, { token: other.token })).status, 404);
  const page = p.url.replace(/^https?:\/\/[^/]+/, '');
  assert.equal((await t.call('GET', page)).status, 200);
  assert.equal((await t.call('GET', page.replace(/until=\d+/, 'until=9999999999'))).status, 403);
});

test('the phone cannot choose the price, and a wrong amount gives nothing', async () => {
  const s = await someone();
  assert.equal((await s.buy({ priceInr: 1 })).body.error.code, 'price_changed');
  assert.equal((await s.buy({ credits: 9999 })).body.error.code, 'price_changed');
  const { id } = (await s.buy()).body;
  await atBank(id, 'captured', { amount: 100 });
  assert.equal((await s.look(id)).status, 'open');
  assert.equal(await s.credits(), 1);
  assert.equal((await row(id)).problem, 'wrong_amount');
});

test('a failed payment gives nothing, and a late one is found by the sweep', async () => {
  const s = await someone();
  const { id } = (await s.buy()).body;
  await atBank(id, 'failed');
  assert.equal((await s.look(id)).status, 'open');
  await t.q(
    "update payments set created_at = now() - interval '2 hours', checked_at = now() - interval '1 hour' where id = $1",
    [id],
  );
  await pay.sweepPayments();
  assert.equal((await row(id)).status, 'closed');
  await atBank(id, 'authorized');
  await t.q("update payments set checked_at = now() - interval '1 hour' where id = $1", [id]);
  await pay.sweepPayments();
  assert.equal((await row(id)).status, 'paid');
  assert.equal(await s.credits(), 1 + s.pack.credits);
});

test('a refund takes the credits first and pays only for unused ones', async () => {
  const s = await paid();
  // Five bought and one free. After spending three, three are left.
  await t.q('update users set credits = 3 where id = $1', [s.user.id]);
  const list = (await admin('GET', `/payments?user=${s.user.id}`)).body;
  const { plan } = list.payments[0];
  assert.deepEqual(plan, { unused: 3, unusedAmount: 29940, full: 49900 });
  const body = { how: 'unused', amount: plan.unusedAmount };
  assert.equal(
    (await admin('POST', `/payments/${s.id}/refund`, { ...body, amount: 49900 })).body.error.code,
    'refund_changed',
  );
  const r = await Promise.all([1, 2, 3].map(() => admin('POST', `/payments/${s.id}/refund`, body)));
  assert.equal(r.filter((x) => x.status === 200).length, 1);
  assert.equal(await t.redis.get('standin:refunds'), '1');
  assert.equal(await s.credits(), 0);
  const p = await row(s.id);
  assert.equal(p.status, 'refunded');
  assert.equal(p.refund_amount, 29940);
  await pay.settle(s.id);
  assert.equal(await s.credits(), 0);
});

test('when Razorpay does not answer, the refund waits and is sent once', async () => {
  const s = await paid();
  // The answer is lost after the credits were taken.
  await t.redis.set('standin:slow', '1');
  await admin('POST', `/payments/${s.id}/refund`, { how: 'full', amount: 49900 });
  assert.equal((await row(s.id)).status, 'refunding');
  await t.q(
    "update payments set refund_id = null, checked_at = now() - interval '1 hour' where id = $1",
    [s.id],
  );
  await t.redis.set('standin:down', '1');
  await pay.sweepPayments();
  assert.equal((await row(s.id)).status, 'refunding');
  assert.equal(await s.credits(), 1);
  await t.redis.del('standin:down');
  await pay.settle(s.id);
  const p = await row(s.id);
  await t.redis.set(
    `standin:${p.refund_id}`,
    JSON.stringify({ id: p.refund_id, status: 'processed' }),
  );
  await pay.settle(s.id);
  assert.equal((await row(s.id)).status, 'refunded');
  assert.equal(await t.redis.get('standin:refunds'), '1');
  assert.equal(await s.credits(), 1);
});

test('a refused refund gives the credits back and can be tried again', async () => {
  const s = await paid();
  await t.redis.set('standin:refuse', '1');
  await admin('POST', `/payments/${s.id}/refund`, { how: 'full', amount: 49900 });
  assert.equal((await row(s.id)).status, 'paid');
  assert.equal((await row(s.id)).problem, 'refund_failed');
  assert.equal(await s.credits(), 1 + s.pack.credits);
  await t.redis.del('standin:refuse');
  await admin('POST', `/payments/${s.id}/refund`, { how: 'full', amount: 49900 });
  assert.equal((await row(s.id)).status, 'refunded');
  assert.equal(await s.credits(), 1);
});

test('money returned outside the panel or through the bank takes the credits back', async () => {
  const a = await paid();
  const pa = await row(a.id);
  await rz.refund(pa.payment_id, pa.amount, 'from-the-dashboard');
  await webhook({
    event: 'refund.processed',
    payload: { refund: { entity: { payment_id: pa.payment_id } } },
  });
  assert.equal(await a.credits(), 1);
  assert.equal((await row(a.id)).status, 'refunded');

  const b = await paid();
  const pb = await row(b.id);
  const dispute = (status) => ({
    event: `payment.dispute.${status}`,
    payload: { dispute: { entity: { payment_id: pb.payment_id, status } } },
  });
  await webhook(dispute('lost'));
  await webhook(dispute('open'));
  await webhook(dispute('lost'));
  assert.equal(await b.credits(), 1);
  assert.equal((await row(b.id)).dispute, 'lost');
});

test('money for a deleted account goes back', async () => {
  const s = await someone();
  const { id } = (await s.buy()).body;
  await atBank(id);
  assert.equal((await t.call('DELETE', '/v1/me', { token: s.token })).status, 200);
  await webhook(await news(id));
  const p = await row(id);
  assert.equal(p.status, 'refunded');
  assert.equal(p.refund_amount, p.amount);
});

test('buying can be switched off, and refunds are only for the admin', async () => {
  const s = await paid();
  const settings = (await admin('GET', '/settings')).body;
  await admin('PUT', '/settings', { ...settings, sales: { open: false } });
  assert.equal((await t.call('GET', '/v1/packs', { token: s.token })).body.buying, 'off');
  assert.equal((await s.buy()).body.error.code, 'buying_off');
  await admin('PUT', '/settings', settings);
  assert.equal((await t.call('GET', '/v1/packs', { token: s.token })).body.buying, 'test');
  const r = await t.call('POST', `/admin/api/payments/${s.id}/refund`, {
    token: s.token,
    body: { how: 'full', amount: 49900 },
  });
  assert.equal(r.status, 401);
  // A live payment is never touched while test keys are in use.
  await t.q('update payments set test = false where id = $1', [s.id]);
  const other = await admin('POST', `/payments/${s.id}/refund`, { how: 'full', amount: 49900 });
  assert.equal(other.body.error.code, 'refund_other_mode');
  assert.equal(await s.credits(), 1 + s.pack.credits);
  assert.equal((await s.look(s.id)).status, 'paid');
});
