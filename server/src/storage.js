// @ts-check
// One interface for private files: local folder in development, any S3-compatible bucket when live.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from './config.js';

const KEY = /^[a-z0-9][a-z0-9/_-]*\.[a-z0-9]{2,5}$/;
const local = (key) => {
  if (!KEY.test(key)) throw new Error('bad file key');
  return path.join(config.storageDir, key);
};
const sign = (method, key, exp, extra = '') =>
  createHmac('sha256', config.FILE_SIGNING_SECRET)
    .update(`${method}\n${key}\n${exp}\n${extra}`)
    .digest('base64url');

export function checkSignature(method, key, exp, sig, extra = '') {
  const want = Buffer.from(sign(method, key, exp, extra));
  const got = Buffer.from(String(sig));
  return (
    Number(exp) > Date.now() / 1000 &&
    want.length === got.length &&
    timingSafeEqual(want, got) &&
    KEY.test(key)
  );
}

function localDriver() {
  const exp = () => Math.floor(Date.now() / 1000) + config.SIGNED_URL_SECONDS;
  return {
    async putUrl(key, mime, size) {
      const x = exp();
      return `${config.API_PUBLIC_URL}/v1/files/${key}?exp=${x}&size=${size}&sig=${sign('PUT', key, x, String(size))}`;
    },
    async getUrl(key, download = '') {
      const x = exp();
      return `${config.API_PUBLIC_URL}/v1/files/${key}?exp=${x}${download ? `&dl=${download}` : ''}&sig=${sign('GET', key, x, download)}`;
    },
    async size(key) {
      return stat(local(key)).then(
        (s) => s.size,
        () => null,
      );
    },
    async toFile(key, dest) {
      await copyFile(local(key), dest);
    },
    async fromFile(key, src) {
      await mkdir(path.dirname(local(key)), { recursive: true });
      await copyFile(src, local(key));
    },
    async remove(key) {
      await rm(local(key), { force: true });
    },
    path: local,
  };
}

function s3Driver() {
  const s3 = new S3Client({
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    credentials: {
      accessKeyId: config.S3_ACCESS_KEY_ID || '',
      secretAccessKey: config.S3_SECRET_ACCESS_KEY || '',
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
  const Bucket = config.S3_BUCKET;
  const expiresIn = config.SIGNED_URL_SECONDS;
  return {
    putUrl: (Key, ContentType, ContentLength) =>
      getSignedUrl(s3, new PutObjectCommand({ Bucket, Key, ContentType, ContentLength }), {
        expiresIn,
        signableHeaders: new Set(['content-type', 'content-length']),
      }),
    getUrl: (Key, download = '') =>
      getSignedUrl(
        s3,
        new GetObjectCommand({
          Bucket,
          Key,
          ...(download && { ResponseContentDisposition: `attachment; filename="${download}"` }),
        }),
        { expiresIn },
      ),
    size: (Key) =>
      s3.send(new HeadObjectCommand({ Bucket, Key })).then(
        (r) => r.ContentLength ?? 0,
        () => null,
      ),
    async toFile(Key, dest) {
      const r = await s3.send(new GetObjectCommand({ Bucket, Key }));
      await pipeline(/** @type {any} */ (r.Body), createWriteStream(dest));
    },
    async fromFile(Key, src, ContentType) {
      const { size } = await stat(src);
      await s3.send(
        new PutObjectCommand({
          Bucket,
          Key,
          Body: createReadStream(src),
          ContentLength: size,
          ContentType,
        }),
      );
    },
    async remove(Key) {
      await s3.send(new DeleteObjectCommand({ Bucket, Key }));
    },
    path: () => {
      throw new Error('only for local storage');
    },
  };
}
export const storage = config.STORAGE_PROVIDER === 's3' ? s3Driver() : localDriver();
