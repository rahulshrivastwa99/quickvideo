const env = import.meta.env;
export const API = (env.VITE_API_URL || '').replace(/\/+$/, '');
export const APK = env.VITE_APK_URL || './download/quick-video.apk';
export const EMAIL = env.VITE_CONTACT_EMAIL || '';
export const INSTAGRAM = (env.VITE_INSTAGRAM || '').replace(/^@/, '');
// Same packs as server/migrations/001_init.sql. Change both together.
export const PACKS = [
  { name: 'Try', reels: 1, price: 0, note: 'Your first reel is free' },
  { name: 'Starter', reels: 5, price: 499 },
  { name: 'Shop', reels: 12, price: 1099, best: true },
  { name: 'Bulk', reels: 30, price: 2499 },
];
