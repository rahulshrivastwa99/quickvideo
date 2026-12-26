// @ts-check
import { buildApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
import { closeQueues } from './queue.js';
import { redis } from './redis.js';

const app = await buildApp();
await app.listen({ port: config.API_PORT, host: '0.0.0.0' });

let closing = false;
for (const s of ['SIGINT', 'SIGTERM'])
  process.on(s, async () => {
    if (closing) return;
    closing = true;
    setTimeout(() => process.exit(1), 15000).unref();
    await app.close();
    await Promise.allSettled([closeQueues(), pool.end(), redis.quit()]);
    process.exit(0);
  });
