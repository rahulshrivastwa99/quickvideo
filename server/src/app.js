// @ts-check
import { existsSync } from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import compress from '@fastify/compress';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import serve from '@fastify/static';
import { ROOT, config } from './config.js';
import { one } from './db.js';
import { redis } from './redis.js';
import { adminRoutes } from './routes/admin.js';
import { appRoutes } from './routes/app.js';
import { fileRoutes } from './routes/files.js';
import { payRoutes } from './routes/pay.js';

export async function buildApp() {
  const app = Fastify({
    logger:
      config.NODE_ENV === 'test'
        ? false
        : {
            level: config.LOG_LEVEL,
            // Phone numbers, codes, tokens and signed links never reach the logs.
            serializers: {
              req: (r) => ({ method: r.method, url: String(r.url).split('?')[0], id: r.id }),
            },
          },
    trustProxy: config.TRUST_PROXY,
    bodyLimit: 64 * 1024,
    requestTimeout: 600000,
  });

  app.setErrorHandler((err, req, reply) => {
    const e = /** @type {any} */ (err);
    const status = e.statusCode && e.statusCode < 600 ? e.statusCode : 500;
    if (status >= 500) req.log.error(e);
    const own = e.name === 'Error' && typeof e.code === 'string' && !e.code.startsWith('FST_');
    reply.code(status).send({
      error: {
        code:
          status === 429 && !own
            ? 'slow_down'
            : own && status !== 500
              ? e.code
              : status >= 500
                ? 'server'
                : 'invalid',
        message: status >= 500 ? 'Something went wrong' : e.message,
        id: req.id,
      },
    });
  });
  app.setNotFoundHandler((_req, reply) =>
    reply.code(404).send({ error: { code: 'not_found', message: 'Not found' } }),
  );

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
        frameSrc: ['https://challenges.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        mediaSrc: ["'self'", 'https:'],
        connectSrc: ["'self'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    hsts: config.isProd,
  });
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    redis,
    nameSpace: 'limit:ip:',
    skipOnError: true,
  });
  await app.register(compress, { encodings: ['br', 'gzip'] });

  app.get('/health', async () => ({ ok: true }));
  app.get('/ready', async (_req, reply) => {
    const [db, queue] = await Promise.all([
      one('select 1 as ok').then(
        () => true,
        () => false,
      ),
      redis.ping().then(
        () => true,
        () => false,
      ),
    ]);
    return reply.code(db && queue ? 200 : 503).send({ db, queue });
  });

  await app.register(appRoutes);
  await app.register(adminRoutes);
  if (config.PAYMENTS_PROVIDER !== 'off') await app.register(payRoutes);
  if (config.PAYMENTS_PROVIDER === 'mock')
    await app.register((await import('./standin/razorpay.js')).standin);
  if (config.STORAGE_PROVIDER === 'local') await app.register(fileRoutes);

  // When the admin panel is built, the same server shows it at /admin/
  const panel = path.join(ROOT, '..', 'admin', 'dist');
  if (existsSync(panel)) {
    await app.register(serve, { root: panel, prefix: '/admin/', wildcard: false });
    app.get('/admin', (_req, reply) => reply.redirect('/admin/'));
  }
  return app;
}
