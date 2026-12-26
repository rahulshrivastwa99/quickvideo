// @ts-check
import { config } from '../config.js';

export async function sendCode(phone, code) {
  if (config.SMS_PROVIDER === 'mock') {
    if (config.NODE_ENV !== 'test') console.log(`\n  Login code for ${phone}: ${code}\n`);
    return;
  }
  const url = new URL('https://control.msg91.com/api/v5/otp');
  url.search = String(
    new URLSearchParams({
      template_id: config.MSG91_TEMPLATE_ID || '',
      mobile: phone.replace('+', ''),
      otp: code,
      otp_expiry: '5',
    }),
  );
  const r = await fetch(url, {
    method: 'POST',
    headers: { authkey: config.MSG91_AUTH_KEY || '', 'content-type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(10000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || body.type !== 'success') throw new Error(`sms not sent (${r.status})`);
}
