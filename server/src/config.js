// @ts-check
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { z } from 'zod';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = process.env.QV_ENV_FILE || path.join(ROOT, '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const blank = (v) => (v === '' ? undefined : v);
const str = (d) => z.preprocess(blank, d === undefined ? z.string() : z.string().default(d));
const opt = z.preprocess(blank, z.string().optional());
const int = (d) => z.preprocess(blank, z.coerce.number().int().nonnegative().default(d));
const bool = (d) =>
  z.preprocess(blank, z.enum(['true', 'false']).default(d)).transform((v) => v === 'true');
const secret = z.preprocess(
  blank,
  z.string().min(32, 'must be at least 32 characters; run: npm run setup'),
);

const Env = z.object({
  NODE_ENV: z.preprocess(
    blank,
    z.enum(['development', 'test', 'staging', 'production']).default('development'),
  ),
  API_PORT: int(4000),
  API_PUBLIC_URL: str('http://localhost:4000'),
  CORS_ORIGINS: str('http://localhost:5173,http://localhost:8081'),
  TRUST_PROXY: bool('false'),
  LOG_LEVEL: str('info'),
  DATABASE_URL: str(),
  REDIS_URL: str('redis://localhost:6379'),
  JWT_ACCESS_SECRET: secret,
  OTP_HASH_SECRET: secret,
  ACCESS_TOKEN_MINUTES: int(15),
  REFRESH_TOKEN_DAYS: int(60),
  SMS_PROVIDER: z.preprocess(blank, z.enum(['mock', 'msg91']).default('mock')),
  MSG91_AUTH_KEY: opt,
  MSG91_TEMPLATE_ID: opt,
  ADMIN_EMAIL: str(),
  ADMIN_PASSWORD: z.preprocess(blank, z.string().min(12, 'must be at least 12 characters')),
  ADMIN_SESSION_SECRET: secret,
  TURNSTILE_SECRET_KEY: opt,
  STORAGE_PROVIDER: z.preprocess(blank, z.enum(['local', 's3']).default('local')),
  LOCAL_STORAGE_DIR: str('storage'),
  FILE_SIGNING_SECRET: secret,
  S3_ENDPOINT: opt,
  S3_REGION: str('auto'),
  S3_BUCKET: opt,
  S3_ACCESS_KEY_ID: opt,
  S3_SECRET_ACCESS_KEY: opt,
  SIGNED_URL_SECONDS: int(900),
  RAW_RETENTION_DAYS: int(30),
  REEL_RETENTION_DAYS: int(180),
  STT_PROVIDER: z.preprocess(blank, z.enum(['script', 'sarvam']).default('script')),
  SARVAM_API_KEY: opt,
  SARVAM_STT_MODEL: str('saaras:v4'),
  LLM_PROVIDER: z.preprocess(blank, z.enum(['rules', 'gemini']).default('rules')),
  GEMINI_API_KEY: opt,
  GEMINI_MODEL: opt,
  RENDER_CONCURRENCY: int(1),
  RENDER_TIMEOUT_SECONDS: int(420),
  MAX_VIDEO_MB: int(200),
  MAX_PHOTO_MB: int(15),
  PAYMENTS_PROVIDER: z.preprocess(blank, z.enum(['off', 'mock', 'razorpay']).default('off')),
  RAZORPAY_KEY_ID: opt,
  RAZORPAY_KEY_SECRET: opt,
  RAZORPAY_WEBHOOK_SECRET: opt,
  APP_SCHEME: str('quickvideo'),
  PUSH_PROVIDER: z.preprocess(blank, z.enum(['off', 'expo']).default('off')),
  EXPO_ACCESS_TOKEN: opt,
  MIN_APP_VERSION: str('0.0.0'),
  LATEST_APP_VERSION: str('0.0.0'),
});

const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  console.error(`Settings are missing or wrong in ${envFile}:\n${lines.join('\n')}`);
  process.exit(1);
}
const e = parsed.data;

const problems = [];
const need = (when, ...keys) => {
  if (when) for (const k of keys) if (!e[k]) problems.push(`${k} is needed`);
};
need(e.SMS_PROVIDER === 'msg91', 'MSG91_AUTH_KEY', 'MSG91_TEMPLATE_ID');
need(
  e.STORAGE_PROVIDER === 's3',
  'S3_ENDPOINT',
  'S3_BUCKET',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
);
need(e.STT_PROVIDER === 'sarvam', 'SARVAM_API_KEY');
need(
  e.PAYMENTS_PROVIDER === 'razorpay',
  'RAZORPAY_KEY_ID',
  'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET',
);
if (e.PAYMENTS_PROVIDER === 'razorpay' && !/^rzp_(test|live)_/.test(e.RAZORPAY_KEY_ID || ''))
  problems.push('RAZORPAY_KEY_ID must start with rzp_test_ or rzp_live_');
need(e.LLM_PROVIDER === 'gemini', 'GEMINI_API_KEY', 'GEMINI_MODEL');
if (e.NODE_ENV === 'production') {
  if (e.SMS_PROVIDER === 'mock') problems.push('SMS_PROVIDER=mock is not allowed in production');
  if (e.PAYMENTS_PROVIDER === 'mock')
    problems.push('PAYMENTS_PROVIDER=mock is not allowed in production');
  // Anyone can pay with a test card, so test keys would give credits away.
  if (e.PAYMENTS_PROVIDER === 'razorpay' && e.RAZORPAY_KEY_ID?.startsWith('rzp_test_'))
    problems.push('RAZORPAY_KEY_ID must be a live key in production');
  if (!e.API_PUBLIC_URL.startsWith('https://'))
    problems.push('API_PUBLIC_URL must use https in production');
}
if (problems.length) {
  console.error(`Settings problem:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

export const config = {
  ...e,
  isProd: e.NODE_ENV === 'production',
  corsOrigins: e.CORS_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  storageDir: path.resolve(ROOT, e.LOCAL_STORAGE_DIR),
};
