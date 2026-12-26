// @ts-check
import pg from 'pg';
import { config } from './config.js';

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
});
pool.on('error', (err) => console.error('database connection lost:', err.message));

/** @param {string} text @param {any[]} [params] */
export const q = async (text, params) => (await pool.query(text, params)).rows;
/** @param {string} text @param {any[]} [params] */
export const one = async (text, params) => (await q(text, params))[0];

/** @template T @param {(c: {q: typeof q, one: typeof one}) => Promise<T>} fn @returns {Promise<T>} */
export async function tx(fn) {
  const c = await pool.connect();
  const cq = async (text, params) => (await c.query(text, params)).rows;
  try {
    await c.query('begin');
    const out = await fn({ q: cq, one: async (t, p) => (await cq(t, p))[0] });
    await c.query('commit');
    return out;
  } catch (err) {
    await c.query('rollback').catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}
