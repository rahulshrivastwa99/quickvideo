// @ts-check
// Buying credits. The rules that keep the money right:
//  - The price and the credits come from our database, never from the phone.
//  - A signed message from the phone or from Razorpay only makes us look. What happened is always
//    read from Razorpay itself, in settle(), and written while the payment row is locked.
//  - Credits are added or taken in the same database step as the status, once per payment.
//  - Anything that breaks halfway is finished by the sweep in jobs.js.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import { moveCredits } from './credits.js';
import { one, q, tx } from './db.js';
import { ApiError } from './errors.js';
import { getSettings } from './features.js';
import * as razorpay from './providers/razorpay.js';

const MINUTES = 30;
/** @typedef {Awaited<ReturnType<typeof one>>} Row */

export const buying = async () =>
  config.PAYMENTS_PROVIDER === 'off' || !(await getSettings()).sales.open
    ? 'off'
    : razorpay.isTest
      ? 'test'
      : 'on';
const audit = (c, action, p, detail = {}) =>
  c.q("insert into audit_log (actor, action, target, detail) values ('system',$1,$2,$3)", [
    action,
    p.id,
    detail,
  ]);

// The page where the customer pays opens in the phone's browser, which is not signed in.
const pageMac = (id, until) =>
  createHmac('sha256', config.FILE_SIGNING_SECRET).update(`pay\n${id}\n${until}`).digest();
const pageLink = (id) => {
  const until = Math.floor(Date.now() / 1000) + MINUTES * 60;
  return `${config.API_PUBLIC_URL}/pay/${id}?until=${until}&key=${pageMac(id, until).toString('base64url')}`;
};
export function checkPageLink(id, until, key) {
  const got = Buffer.from(String(key), 'base64url');
  const want = pageMac(id, until);
  if (
    got.length !== want.length ||
    !timingSafeEqual(got, want) ||
    Number(until) * 1000 < Date.now()
  )
    throw new ApiError(403, 'link_old');
}

export const showPayment = (p) => ({
  id: p.id,
  status: p.status === 'closed' ? 'open' : p.status,
  credits: p.credits,
  priceInr: p.amount / 100,
  refundInr: p.refund_amount / 100,
  number: p.payment_id,
  moving: Boolean(p.moving),
  createdAt: p.created_at,
});

/** Starts a payment, or goes on with the one that is already open for this pack. */
export async function startPayment(user, { packId, priceInr, credits }) {
  if ((await buying()) === 'off') throw new ApiError(403, 'buying_off');
  const pack = await one('select * from packs where id = $1 and active', [packId]);
  if (!pack) throw new ApiError(404, 'not_found');
  // Nobody pays a price they did not see.
  if (pack.price_inr !== priceInr || pack.credits !== credits)
    throw new ApiError(409, 'price_changed');
  const amount = pack.price_inr * 100;
  if (amount < 100) throw new ApiError(403, 'buying_off');
  await q(
    `update payments set status = 'closed' where user_id = $1 and pack_id = $2 and status = 'open'
     and (amount <> $3 or credits <> $4 or test <> $5 or created_at < now() - make_interval(mins => $6))`,
    [user.id, pack.id, amount, pack.credits, razorpay.isTest, MINUTES],
  );
  await q(
    `insert into payments (user_id, pack_id, pack_name, credits, amount, test) values ($1,$2,$3,$4,$5,$6)
     on conflict (user_id, pack_id) where status = 'open' do nothing`,
    [user.id, pack.id, pack.name_en, pack.credits, amount, razorpay.isTest],
  );
  let p = await one(
    "select * from payments where user_id = $1 and pack_id = $2 and status = 'open'",
    [user.id, pack.id],
  );
  if (!p) throw new ApiError(409, 'try_later');
  try {
    if (p.order_id) {
      // It may already be paid without the phone knowing. Then nobody is asked to pay again.
      p = await settle(p.id);
    } else {
      const order = await razorpay.createOrder(amount, p.id);
      await q('update payments set order_id = $2 where id = $1 and order_id is null', [
        p.id,
        order.id,
      ]);
    }
  } catch (err) {
    console.error('payment could not start:', err.message);
    throw new ApiError(503, 'pay_down');
  }
  return { ...showPayment(p), url: p.status === 'open' ? pageLink(p.id) : null };
}

/** Takes back the credits that still exist. Spent credits stay spent. Returns how many were taken. */
async function takeBack(c, p, wanted, ref) {
  if (!p.user_id || wanted <= 0) return 0;
  const u = await c.one('select credits from users where id = $1 for update', [p.user_id]);
  const n = Math.min(u?.credits ?? 0, wanted, p.credits - p.refund_credits);
  if (n > 0) await moveCredits(c, p.user_id, -n, 'money_back', ref);
  return Math.max(n, 0);
}

/** Money went back without us asking, from the Razorpay dashboard or through the bank. */
async function moneyLeft(c, p, total, by) {
  const total_ = Math.min(total, p.amount);
  if (total_ <= p.refund_amount) return;
  const wanted = Math.round((p.credits * (total_ - p.refund_amount)) / p.amount);
  const taken = await takeBack(c, p, wanted, `${p.id}-${by}-${total_}`);
  await c.q(
    `update payments set status = 'refunded', refund_amount = $2, refund_credits = refund_credits + $3, refund_by = $4,
     refunded_at = now() where id = $1`,
    [p.id, total_, taken, by],
  );
  await audit(c, 'payment_refunded', p, { by, rupees: total_ / 100, creditsTaken: taken });
}

/**
 * Asks Razorpay what happened to this order and makes our records match. Safe to call at any time,
 * any number of times and from several places at once.
 * @returns {Promise<Row>}
 */
export async function settle(id) {
  const p = await one('select * from payments where id = $1', [id]);
  if (!p?.order_id || p.test !== razorpay.isTest) return p;
  const right = (x) => x.order_id === p.order_id && x.amount === p.amount && x.currency === 'INR';
  const taken = (list) =>
    list
      .filter((x) => x.status === 'captured' || x.status === 'refunded')
      .sort((a, b) => a.created_at - b.created_at);

  let list = await razorpay.paymentsOf(p.order_id);
  const held = list.find((x) => x.status === 'authorized' && right(x));
  if (held && p.user_id && !p.payment_id && !taken(list).length) {
    // The bank has said yes and holds the money. Two of us may do this together, so look again after.
    await razorpay.capture(held.id, p.amount).catch((err) => {
      if (!err.final) throw err;
    });
    list = await razorpay.paymentsOf(p.order_id);
  }
  const money = taken(list);

  const extra = await tx(async (c) => {
    const row = await c.one('select * from payments where id = $1 for update', [id]);
    await c.q('update payments set checked_at = now() where id = $1', [id]);
    const main = row.payment_id
      ? money.find((x) => x.id === row.payment_id)
      : money.find((x) => right(x));
    if (main && !row.payment_id) {
      const next = { ...row, payment_id: main.id };
      const user = row.user_id && !main.amount_refunded;
      await c.q(
        `update payments set status = $2, payment_id = $3, method = $4, paid_at = now(), problem = '' where id = $1`,
        [id, 'paid', main.id, String(main.method || '').slice(0, 20)],
      );
      if (user) {
        await moveCredits(c, row.user_id, row.credits, 'bought', row.id);
        await audit(c, 'payment_paid', row, { rupees: row.amount / 100, credits: row.credits });
      } else if (main.amount_refunded) {
        // Paid and already returned before we saw it: no credits were given, so none are taken.
        await moneyLeft(c, { ...next, user_id: null }, main.amount_refunded, 'razorpay');
      } else {
        // The account was deleted before the money came.
        await c.q(
          `update payments set status = 'refunding', refund_try = 1, refund_amount = amount, refund_by = 'system',
           refund_note = 'The account no longer exists' where id = $1`,
          [id],
        );
      }
    } else if (main && row.status !== 'refunding' && main.amount_refunded > row.refund_amount) {
      await moneyLeft(c, row, main.amount_refunded, 'razorpay');
    } else if (!main && money.length && !row.problem) {
      // Never give credits for an amount we did not ask for.
      await c.q("update payments set problem = 'wrong_amount' where id = $1", [id]);
      await audit(c, 'payment_wrong', row, { paid: money[0].amount / 100 });
    }
    // A second payment for the same order is always sent back.
    const twice = main ? money.filter((x) => x.id !== main.id && !x.amount_refunded) : [];
    if (twice.length) await c.q("update payments set problem = 'paid_twice' where id = $1", [id]);
    else if (row.problem === 'paid_twice')
      await c.q("update payments set problem = '' where id = $1", [id]);
    return twice;
  });
  for (const x of extra) {
    const sent = await razorpay.refund(x.id, x.amount, `extra-${x.id}`).catch((err) => {
      // The mark stays on the payment, so the sweep tries again.
      console.error('second payment:', err.message);
    });
    if (!sent) continue;
    await tx(async (c) => {
      await c.one('select 1 from payments where id = $1 for update', [id]);
      const had = await c.one(
        "select 1 from audit_log where action = 'payment_twice' and detail->>'number' = $1",
        [x.id],
      );
      if (!had) await audit(c, 'payment_twice', p, { number: x.id, rupees: x.amount / 100 });
    });
  }
  const now = await one('select * from payments where id = $1', [id]);
  // "created" means the customer has begun and the bank has not answered yet.
  if (now.status !== 'refunding')
    return { ...now, moving: list.some((x) => x.status === 'created') };
  return sendRefund(id);
}

/** What a refund would do right now: money for unused credits only, or all of it. */
export function refundPlan(p, credits) {
  const unused = Math.min(credits ?? 0, p.credits);
  return { unused, unusedAmount: Math.floor((p.amount * unused) / p.credits), full: p.amount };
}
/** The credits go first, so they cannot be spent while the money is on its way back. */
export async function startRefund(id, { how, amount, note }, actor) {
  // First see whether the money already went back some other way.
  await settle(id).catch(() => {
    throw new ApiError(503, 'pay_down');
  });
  await tx(async (c) => {
    const p = await c.one('select * from payments where id = $1 for update', [id]);
    if (!p) throw new ApiError(404, 'not_found');
    // A test payment cannot be returned with live keys, or the other way round.
    if (p.test !== razorpay.isTest) throw new ApiError(409, 'refund_other_mode');
    if (p.status !== 'paid') throw new ApiError(409, 'refund_done');
    const u = await c.one('select credits from users where id = $1 for update', [p.user_id]);
    const plan = refundPlan(p, u?.credits);
    const back = how === 'full' ? plan.full : plan.unusedAmount;
    // The admin agreed to an exact amount. If the customer made a reel meanwhile, ask again.
    if (back !== amount) throw new ApiError(409, 'refund_changed');
    if (back < 100) throw new ApiError(409, 'refund_nothing');
    const n = p.refund_try + 1;
    const taken = await takeBack(c, p, plan.unused, `${p.id}-${n}`);
    await c.q(
      `update payments set status = 'refunding', refund_try = $2, refund_id = null, refund_amount = $3, refund_credits = $4,
       refund_by = 'admin', refund_note = $5, problem = '' where id = $1`,
      [id, n, back, taken, note],
    );
    await c.q(
      "insert into audit_log (actor, action, target, detail) values ($1,'refund_started',$2,$3)",
      [actor, id, { rupees: back / 100, creditsTaken: taken, note }],
    );
  });
  return sendRefund(id);
}

/** Sends a waiting refund, or looks how it is going. @returns {Promise<Row>} */
async function sendRefund(id) {
  const p = await one('select * from payments where id = $1', [id]);
  if (p.status !== 'refunding' || p.test !== razorpay.isTest) return p;
  let r;
  try {
    r = p.refund_id
      ? await razorpay.getRefund(p.refund_id)
      : await razorpay.refund(p.payment_id, p.refund_amount, `${p.id}-${p.refund_try}`);
  } catch (err) {
    console.error('refund:', err.message);
    // Not knowing is not a no. The sweep sends the same refund again with the same key.
    if (!err.final || p.refund_id) return p;
    r = { status: 'failed', why: err.message };
  }
  await tx(async (c) => {
    const row = await c.one('select * from payments where id = $1 for update', [id]);
    // Someone else finished this one, or a newer refund has started.
    if (row.status !== 'refunding' || row.refund_try !== p.refund_try) return;
    if (r.status === 'failed') {
      if (row.user_id && row.refund_credits)
        await moveCredits(
          c,
          row.user_id,
          row.refund_credits,
          'refund_failed',
          `${id}-${row.refund_try}`,
        );
      await c.q(
        `update payments set status = 'paid', refund_id = null, refund_amount = 0, refund_credits = 0, refund_by = '',
         problem = 'refund_failed' where id = $1`,
        [id],
      );
      await audit(c, 'refund_failed', row, { why: r.why || '' });
      return;
    }
    await c.q(
      `update payments set refund_id = $2, checked_at = now(), status = case when $3 then 'refunded' else status end,
       refunded_at = case when $3 then now() end where id = $1`,
      [id, r.id, r.status === 'processed'],
    );
    if (r.status === 'processed')
      await audit(c, 'refund_sent', row, { rupees: row.refund_amount / 100 });
  });
  return one('select * from payments where id = $1', [id]);
}

/** A signed message from Razorpay. It only tells us which payment to look at. */
export async function onWebhook(event) {
  const orderId = event?.payload?.order?.entity?.id ?? event?.payload?.payment?.entity?.order_id;
  const dispute = event?.payload?.dispute?.entity;
  const refund = event?.payload?.refund?.entity;
  const p = await one('select * from payments where order_id = $1 or payment_id = $2', [
    orderId ?? '',
    dispute?.payment_id ?? refund?.payment_id ?? '',
  ]);
  if (!p) return;
  if (dispute)
    await tx(async (c) => {
      const row = await c.one('select * from payments where id = $1 for update', [p.id]);
      // Messages can arrive in any order. Won and lost are final.
      if (['won', 'lost'].includes(row.dispute)) return;
      const state = String(dispute.status || 'open').slice(0, 20);
      if (state === row.dispute) return;
      await c.q('update payments set dispute = $2 where id = $1', [row.id, state]);
      await audit(c, 'payment_dispute', row, { state });
      if (state === 'lost') await moneyLeft(c, row, row.amount, 'bank');
    });
  await settle(p.id);
}

/** Run every minute: finishes payments and refunds whose news never reached us. */
export async function sweepPayments() {
  if (config.PAYMENTS_PROVIDER === 'off') return;
  await q(
    "update payments set status = 'closed' where status = 'open' and created_at < now() - make_interval(mins => $1)",
    [MINUTES],
  );
  // Often at first, then less, for five days. That is longer than a bank takes to make up its mind.
  const rows = await q(
    `select id from payments where order_id is not null and test = $1 and (
       (status in ('open','closed') and created_at > now() - interval '5 days'
         and checked_at < now() - greatest(interval '1 minute', least(interval '1 hour', (now() - created_at) / 10)))
       or (problem = 'paid_twice' and checked_at < now() - interval '2 minutes')
       or (status = 'paid' and paid_at > now() - interval '3 days' and checked_at < now() - interval '6 hours')
       or (status = 'refunding' and checked_at < now() - interval '1 minute' * least(60, 1 + refund_try))
     ) order by checked_at limit 100`,
    [razorpay.isTest],
  );
  for (const r of rows)
    await settle(r.id).catch(async (err) => {
      console.error('payment check:', err.message);
      await q('update payments set checked_at = now() where id = $1', [r.id]);
    });
}
