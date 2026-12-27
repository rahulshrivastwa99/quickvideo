// @ts-check
// Test settings. Never uses the real .env, the real database or any outside service.
import os from 'node:os';
import path from 'node:path';

const s = (c) => c.repeat(40);
Object.assign(process.env, {
  QV_ENV_FILE: '/nonexistent',
  NODE_ENV: 'test',
  API_PUBLIC_URL: 'http://localhost:4999',
  API_PORT: '4999',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ||
    'postgresql://quickvideo:quickvideo_local@localhost:5432/quickvideo_test',
  REDIS_URL: process.env.TEST_REDIS_URL || 'redis://localhost:6379/9',
  JWT_ACCESS_SECRET: s('a'),
  OTP_HASH_SECRET: s('b'),
  ADMIN_SESSION_SECRET: s('c'),
  FILE_SIGNING_SECRET: s('d'),
  ADMIN_EMAIL: 'boss@example.com',
  ADMIN_PASSWORD: 'correct-horse-battery',
  LOCAL_STORAGE_DIR: path.join(os.tmpdir(), 'qv-test-storage'),
  PAYMENTS_PROVIDER: 'mock',
  SMS_PROVIDER: 'mock',
  STT_PROVIDER: 'script',
  LLM_PROVIDER: 'rules',
  PUSH_PROVIDER: 'off',
  TURNSTILE_SECRET_KEY: '',
});

export async function start() {
  const { migrate } = await import('../src/migrate.js');
  const { pool, q } = await import('../src/db.js');
  const { redis } = await import('../src/redis.js');
  const { queues, closeQueues } = await import('../src/queue.js');
  const { buildApp } = await import('../src/app.js');
  await migrate();
  await q('truncate users, otps, audit_log, payments cascade');
  await redis.flushdb();
  const app = await buildApp();
  // The payment stand-in is reached over the network, like the real one.
  await app.listen({ port: 4999, host: '127.0.0.1' });
  const call = async (method, url, { body, token, cookie, headers } = /** @type {any} */ ({})) => {
    const r = await app.inject({
      method,
      url,
      payload: body,
      headers: {
        ...(token && { authorization: `Bearer ${token}` }),
        ...(cookie && { cookie }),
        ...headers,
      },
    });
    return {
      status: r.statusCode,
      body: /json/.test(String(r.headers['content-type'])) ? r.json() : r.body,
      headers: r.headers,
    };
  };
  const login = async (phone) => {
    const { body } = await call('POST', '/v1/auth/otp', { body: { phone } });
    const r = await call('POST', '/v1/auth/verify', { body: { phone, code: body.devCode } });
    return r.body;
  };
  const stop = async () => {
    for (const x of Object.values(queues)) await x.obliterate({ force: true });
    await app.close();
    await closeQueues();
    await pool.end();
    await redis.quit();
  };
  return { app, call, login, q, redis, queues, stop };
}
