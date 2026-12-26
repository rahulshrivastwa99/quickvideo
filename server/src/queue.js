// @ts-check
import { Queue } from 'bullmq';
import { config } from './config.js';

const url = new URL(config.REDIS_URL);
export const connection = {
  host: url.hostname,
  port: Number(url.port || 6379),
  username: decodeURIComponent(url.username) || undefined,
  password: decodeURIComponent(url.password) || undefined,
  db: Number(url.pathname.slice(1) || 0),
  ...(url.protocol === 'rediss:' && { tls: {} }),
};
export const prefix = config.NODE_ENV === 'test' ? 'qvtest' : 'qv';

const make = (name, attempts) => {
  const queue = new Queue(name, {
    connection: { ...connection, enableOfflineQueue: false, maxRetriesPerRequest: 1 },
    prefix,
    defaultJobOptions: {
      attempts,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: true,
      removeOnFail: true,
    },
  });
  queue.on('error', (err) => console.error(`queue ${name}:`, err.message));
  return queue;
};
export const queues = {
  analyse: make('analyse', 3),
  render: make('render', 2),
  chores: make('chores', 5),
};

/** The reel is already saved as waiting, so if Redis is away the sweeper adds the job later. */
const add = (queue, name, data, jobId) =>
  queue
    .add(name, data, { jobId })
    .catch((err) => console.error('job will be added later:', err.message));

export const addAnalyse = (reelId) =>
  add(queues.analyse, 'analyse', { reelId }, `analyse-${reelId}`);
export const addRender = (reelId, renderKey) =>
  add(queues.render, 'render', { reelId, renderKey }, `render-${reelId}-${renderKey}`);
export const addPush = (userId, kind, reelId) =>
  add(queues.chores, 'push', { userId, kind, reelId }, undefined);
export async function removeFiles(keys) {
  const list = keys.filter(Boolean);
  for (let i = 0; i < list.length; i += 200)
    await add(queues.chores, 'files', { keys: list.slice(i, i + 200) }, undefined);
}
export const closeQueues = () => Promise.all(Object.values(queues).map((q) => q.close()));
