// @ts-check
import { Redis } from 'ioredis';
import { config } from './config.js';
import { ApiError } from './errors.js';

/** For normal requests: gives up fast, so a lost Redis never hangs a phone. */
export const redis = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: 1,
  connectTimeout: 4000,
  commandTimeout: 4000,
});
redis.on('error', (err) => console.error('redis:', err.message));

/** Counts tries in a time window and refuses when there are too many. */
export async function limit(name, max, seconds, code = 'slow_down') {
  const key = `limit:${name}`;
  let n;
  try {
    const r = await redis.multi().incr(key).expire(key, seconds, 'NX').exec();
    n = Number(r?.[0][1]);
  } catch {
    throw new ApiError(503, 'try_later');
  }
  if (n > max) throw new ApiError(429, code);
}
