// @ts-check
// Talks to Razorpay. With PAYMENTS_PROVIDER=mock the same code talks to a stand-in on this machine.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';

const mock = config.PAYMENTS_PROVIDER === 'mock';
const made = (name) =>
  createHmac('sha256', config.FILE_SIGNING_SECRET).update(`standin ${name}`).digest('hex');
export const keys = mock
  ? { id: 'rzp_test_standin', secret: made('key'), webhook: made('webhook') }
  : {
      id: config.RAZORPAY_KEY_ID || '',
      secret: config.RAZORPAY_KEY_SECRET || '',
      webhook: config.RAZORPAY_WEBHOOK_SECRET || '',
    };
export const isTest = keys.id.startsWith('rzp_test_');
export const checkoutJs = mock
  ? '/standin-razorpay/checkout.js'
  : 'https://checkout.razorpay.com/v1/checkout.js';
const base = mock
  ? `http://127.0.0.1:${config.API_PORT}/standin-razorpay/v1`
  : 'https://api.razorpay.com/v1';

export class RazorpayError extends Error {
  /** @param {string} message @param {boolean} final true when Razorpay clearly said no and trying again is pointless */
  constructor(message, final) {
    super(message);
    this.final = final;
  }
}

/** @param {string} method @param {string} path @param {object} [body] @param {Record<string,string>} [headers] */
async function call(method, path, body, headers) {
  let r;
  let data;
  try {
    r = await fetch(base + path, {
      method,
      headers: {
        authorization: `Basic ${Buffer.from(`${keys.id}:${keys.secret}`).toString('base64')}`,
        ...(body && { 'content-type': 'application/json' }),
        ...headers,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    data = await r.json();
  } catch (err) {
    throw new RazorpayError(`no answer: ${err.message}`, false);
  }
  if (!r.ok)
    throw new RazorpayError(
      `${r.status} ${data?.error?.description || ''}`.slice(0, 200),
      r.status < 500 && ![408, 409, 429].includes(r.status),
    );
  return data;
}

const at = encodeURIComponent;
export const createOrder = (amount, receipt) =>
  call('POST', '/orders', { amount, currency: 'INR', receipt });
/** @returns {Promise<any[]>} */
export const paymentsOf = async (orderId) =>
  (await call('GET', `/orders/${at(orderId)}/payments`)).items;
export const capture = (paymentId, amount) =>
  call('POST', `/payments/${at(paymentId)}/capture`, { amount, currency: 'INR' });
/** The same key always gives the same refund, however often it is sent. */
export const refund = (paymentId, amount, key) =>
  call(
    'POST',
    `/payments/${at(paymentId)}/refund`,
    { amount, speed: 'normal', receipt: key },
    { 'x-refund-idempotency': key },
  );
export const getRefund = (id) => call('GET', `/refunds/${at(id)}`);

const signed = (secret, data, signature) => {
  if (!secret || typeof signature !== 'string') return false;
  const want = createHmac('sha256', secret).update(data).digest();
  const got = Buffer.from(signature, 'hex');
  return got.length === want.length && timingSafeEqual(got, want);
};
export const checkoutSigned = (orderId, paymentId, signature) =>
  signed(keys.secret, `${orderId}|${paymentId}`, signature);
/** @param {Buffer} raw */
export const webhookSigned = (raw, signature) => signed(keys.webhook, raw, signature);
