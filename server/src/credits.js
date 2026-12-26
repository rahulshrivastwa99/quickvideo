// @ts-check
import { ApiError } from './errors.js';

/**
 * Adds or takes credits once per reference. Repeating the same call changes nothing.
 * @param {{one: typeof import('./db.js').one}} c
 */
export async function moveCredits(c, userId, amount, reason, ref, note = '') {
  const entry = await c.one(
    `insert into credit_entries (user_id, amount, reason, ref, note) values ($1,$2,$3,$4,$5)
     on conflict (user_id, reason, ref) do nothing returning id`,
    [userId, amount, reason, ref, note],
  );
  if (!entry) return false;
  const ok = await c.one(
    'update users set credits = credits + $2 where id = $1 and credits + $2 >= 0 returning credits',
    [userId, amount],
  );
  if (!ok) throw new ApiError(402, 'no_credits');
  return true;
}
