// @ts-check
import { existsSync } from 'node:fs';
import path from 'node:path';
import { Worker } from 'bullmq';
import { ROOT, config } from './config.js';
import { pool } from './db.js';
import { analyse, chores, gaveUp, render } from './jobs.js';
import { closeQueues, connection, prefix, queues } from './queue.js';
import { redis } from './redis.js';

if (!existsSync(path.join(ROOT, 'models', 'silueta.onnx')))
  console.warn('The photo model is missing, so backgrounds stay. Run: npm run setup');

/** @param {string} name @param {any} fn @param {object} o */
const start = (name, fn, o) => {
  const w = new Worker(name, fn, { connection, prefix, maxStalledCount: 1, ...o });
  w.on('error', (err) => console.error(`worker ${name}:`, err.message));
  w.on('failed', (job, err) => {
    console.error(`${name} did not work (try ${job?.attemptsMade}):`, err.message.slice(0, 300));
    if (!job || name === 'chores') return;
    const last = err.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts.attempts ?? 1);
    if (last)
      gaveUp(job, err).catch((e) => console.error('could not save the failure:', e.message));
  });
  w.on('completed', (job) => {
    if (name !== 'chores') console.log(`${name} done`, job.data.reelId);
  });
  return w;
};
const workers = [
  start('analyse', analyse, { concurrency: 2, lockDuration: 60000 }),
  start('render', render, { concurrency: config.RENDER_CONCURRENCY, lockDuration: 120000 }),
  start('chores', chores, { concurrency: 5 }),
];
await queues.chores.upsertJobScheduler('sweep', { every: 60000 }, { name: 'sweep' });
await queues.chores.upsertJobScheduler(
  'clean',
  { pattern: '30 3 * * *', tz: 'Asia/Kolkata' },
  { name: 'clean' },
);
console.log(`Worker is ready. Reels at a time: ${config.RENDER_CONCURRENCY}`);

let closing = false;
for (const s of ['SIGINT', 'SIGTERM'])
  process.on(s, async () => {
    if (closing) return;
    closing = true;
    // Unfinished reels go back to the queue and another worker picks them up.
    setTimeout(() => process.exit(0), 20000).unref();
    await Promise.allSettled(workers.map((w) => w.close()));
    await Promise.allSettled([closeQueues(), pool.end(), redis.quit()]);
    process.exit(0);
  });
