// @ts-check
// Private files for local storage. Every address is signed and runs out. With S3 or R2 this is not used.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { config } from '../config.js';
import { ApiError } from '../errors.js';
import { checkSignature, storage } from '../storage.js';

const TYPES = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

/** @param {import('fastify').FastifyInstance} app */
export async function fileRoutes(app) {
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', (_req, payload, done) => done(null, payload));

  app.put('/v1/files/*', { bodyLimit: config.MAX_VIDEO_MB * 1048576 }, async (req, reply) => {
    const key = /** @type {any} */ (req.params)['*'];
    const { exp, sig, size } = /** @type {any} */ (req.query);
    if (!checkSignature('PUT', key, exp, sig, String(size)))
      throw new ApiError(403, 'link_expired');
    const want = Number(size);
    // Checked before reading, so the phone gets a clear answer instead of a cut connection.
    const says = Number(req.headers['content-length']);
    if (says > want) throw new ApiError(413, 'file_too_big');
    if (says !== want) throw new ApiError(400, 'upload_cut');
    const dest = storage.path(key);
    const temp = `${dest}.${randomUUID()}.part`;
    await mkdir(path.dirname(dest), { recursive: true });
    let got = 0;
    const count = new Transform({
      transform(chunk, _e, cb) {
        got += chunk.length;
        cb(got > want ? new ApiError(413, 'file_too_big') : null, chunk);
      },
    });
    try {
      await pipeline(/** @type {any} */ (req.body), count, createWriteStream(temp));
      if (got !== want) throw new ApiError(400, 'upload_cut');
      await rename(temp, dest);
    } catch (err) {
      await rm(temp, { force: true });
      throw err;
    }
    return reply.code(204).send();
  });

  app.get('/v1/files/*', async (req, reply) => {
    const key = /** @type {any} */ (req.params)['*'];
    const { exp, sig, dl = '' } = /** @type {any} */ (req.query);
    if (!checkSignature('GET', key, exp, sig, dl)) throw new ApiError(403, 'link_expired');
    const file = storage.path(key);
    const info = await stat(file).catch(() => null);
    if (!info) throw new ApiError(404, 'not_found');
    reply
      .type(TYPES[key.split('.').pop()] || 'application/octet-stream')
      .header('accept-ranges', 'bytes')
      .header('cross-origin-resource-policy', 'cross-origin')
      .header('cache-control', 'private, max-age=600');
    if (dl) reply.header('content-disposition', `attachment; filename="${dl}"`);
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, info.size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), info.size - 1) : info.size - 1;
      if (start > end)
        return reply.code(416).header('content-range', `bytes */${info.size}`).send();
      reply
        .code(206)
        .header('content-range', `bytes ${start}-${end}/${info.size}`)
        .header('content-length', end - start + 1);
      return reply.send(createReadStream(file, { start, end }));
    }
    return reply.header('content-length', info.size).send(createReadStream(file));
  });
}
