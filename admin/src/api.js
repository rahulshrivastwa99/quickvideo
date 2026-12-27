export class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
export async function api(method, path, body) {
  let r;
  try {
    r = await fetch(`/admin/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError('network', 0);
  }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(data?.error?.code || 'server', r.status);
  return data;
}
const WHY = {
  network: 'No connection. Check your internet and try again.',
  wrong_login: 'The email or password is not right.',
  slow_down: 'Too many tries. Wait 15 minutes.',
  human_check: 'The human check did not pass. Try again.',
  already_there: 'This customer is already here.',
  no_credits: 'The customer does not have that many credits.',
  invalid: 'Please check what you filled in.',
  not_ready: 'This reel cannot be made again right now.',
  reels_running: 'The customer already has reels being made.',
  pay_down: 'Razorpay does not answer. Nothing was changed. Try again soon.',
  refund_other_mode: 'This payment was made with other Razorpay keys (test or live).',
  refund_no: 'Razorpay refused the refund. The credits were put back.',
  refund_done: 'This payment is already returned or on its way back.',
  refund_changed: 'The customer used or got credits just now. Look at the new amount.',
  refund_nothing: 'There is nothing left to return.',
  files_gone: 'The recording was already removed.',
};
export const why = (e) => WHY[e?.code] || 'Something went wrong. Please try again.';
