// @ts-check
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { config } from './config.js';
import { moveCredits } from './credits.js';
import { one, q, tx } from './db.js';
import { ApiError } from './errors.js';
import { getSettings } from './features.js';
import { sendCode } from './providers/sms.js';
import { limit } from './redis.js';

const key = new TextEncoder().encode(config.JWT_ACCESS_SECRET);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const codeHash = (phone, code) =>
  createHmac('sha256', config.OTP_HASH_SECRET).update(`${phone}:${code}`).digest('hex');
const GRACE_SECONDS = 60;

export async function requestCode(phone, ip) {
  await limit(`otp-ip:${ip}`, 20, 3600);
  await limit(`otp-gap:${phone}`, 1, 30, 'code_just_sent');
  await limit(`otp-phone:${phone}`, 5, 3600);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await q(
    `insert into otps (phone, code_hash, expires_at) values ($1,$2, now() + interval '5 minutes')
     on conflict (phone) do update set code_hash = $2, attempts = 0, expires_at = excluded.expires_at, created_at = now()`,
    [phone, codeHash(phone, code)],
  );
  try {
    await sendCode(phone, code);
  } catch (err) {
    console.error(err.message);
    throw new ApiError(502, 'code_not_sent');
  }
  return config.SMS_PROVIDER === 'mock' && ['development', 'test'].includes(config.NODE_ENV)
    ? code
    : undefined;
}

async function accessToken(userId, sessionId) {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setAudience('app')
    .setIssuedAt()
    .setExpirationTime(`${config.ACCESS_TOKEN_MINUTES}m`)
    .sign(key);
}

export async function verifyCode(phone, code, device, ip) {
  await limit(`verify-ip:${ip}`, 40, 3600);
  // Counting the try and reading the code is one step, so parallel guesses cannot get extra tries.
  const row = await one(
    'update otps set attempts = attempts + 1 where phone = $1 and attempts < 5 and expires_at > now() returning code_hash',
    [phone],
  );
  const got = Buffer.from(codeHash(phone, code));
  if (!row || !timingSafeEqual(Buffer.from(row.code_hash), got))
    throw new ApiError(400, 'wrong_code');
  const { signup } = await getSettings();
  const refreshToken = randomBytes(32).toString('base64url');
  const out = await tx(async (c) => {
    const used = await c.one(
      'delete from otps where phone = $1 and code_hash = $2 returning phone',
      [phone, row.code_hash],
    );
    if (!used) throw new ApiError(400, 'wrong_code');
    let user = await c.one('select * from users where phone = $1', [phone]);
    let isNew = false;
    if (!user) {
      if (!signup.open) throw new ApiError(403, 'signup_closed');
      user = await c.one('insert into users (phone) values ($1) returning *', [phone]);
      isNew = true;
      if (signup.freeCredits) {
        await moveCredits(c, user.id, signup.freeCredits, 'welcome', 'welcome');
        user.credits = signup.freeCredits;
      }
    }
    if (user.status === 'suspended') throw new ApiError(403, 'account_paused');
    const session = await c.one(
      `insert into sessions (user_id, token_hash, device, expires_at) values ($1,$2,$3, now() + make_interval(days => $4)) returning id`,
      [user.id, sha(refreshToken), device, config.REFRESH_TOKEN_DAYS],
    );
    return { user, isNew, sid: session.id };
  });
  return { accessToken: await accessToken(out.user.id, out.sid), refreshToken, isNew: out.isNew };
}

export async function refresh(token) {
  const hash = sha(token);
  const next = randomBytes(32).toString('base64url');
  const out = await tx(async (c) => {
    const s = await c.one(
      `select s.*, u.status from sessions s join users u on u.id = s.user_id
       where (s.token_hash = $1 or s.prev_token_hash = $1) and s.revoked_at is null and s.expires_at > now() for update of s`,
      [hash],
    );
    if (!s) return null;
    if (s.status === 'suspended') throw new ApiError(403, 'account_paused');
    if (s.token_hash !== hash) {
      // An old token right after a change usually means the phone lost our reply. Later it means someone copied it.
      const age = (Date.now() - new Date(s.rotated_at).getTime()) / 1000;
      if (age > GRACE_SECONDS) {
        await c.q('update sessions set revoked_at = now() where id = $1', [s.id]);
        return null;
      }
      await c.q('update sessions set token_hash = $2 where id = $1', [s.id, sha(next)]);
    } else
      await c.q(
        `update sessions set prev_token_hash = token_hash, token_hash = $2, rotated_at = now(),
         expires_at = now() + make_interval(days => $3) where id = $1`,
        [s.id, sha(next), config.REFRESH_TOKEN_DAYS],
      );
    return s;
  });
  if (!out) throw new ApiError(401, 'signed_out');
  return { accessToken: await accessToken(out.user_id, out.id), refreshToken: next };
}

export const logout = (token) =>
  q('update sessions set revoked_at = now() where token_hash = $1 or prev_token_hash = $1', [
    sha(token),
  ]);

/** Fastify hook: only signed-in customers pass. Paused accounts and ended sessions stop at once. */
export async function requireUser(req) {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token) throw new ApiError(401, 'signed_out');
  let claims;
  try {
    claims = (await jwtVerify(token, key, { audience: 'app', algorithms: ['HS256'] })).payload;
  } catch {
    throw new ApiError(401, 'signed_out');
  }
  const user = await one(
    `select u.*, s.id as session_id from users u join sessions s on s.user_id = u.id
     where u.id = $1 and s.id = $2 and s.revoked_at is null`,
    [claims.sub, claims.sid],
  );
  if (!user) throw new ApiError(401, 'signed_out');
  if (user.status === 'suspended') throw new ApiError(403, 'account_paused');
  req.user = user;
}
