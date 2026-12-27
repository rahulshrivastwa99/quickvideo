// @ts-check
// What each customer may do. The admin sets defaults for all and can change any of them for one customer.
import { z } from 'zod';
import { TEMPLATES } from './engine/compose.js';
import { q } from './db.js';

export const Features = z.strictObject({
  maxShops: z.number().int().min(1).max(20),
  maxClipSeconds: z.number().int().min(10).max(30),
  maxPhotos: z.number().int().min(1).max(10),
  templates: z.array(z.enum(/** @type {[string, ...string[]]} */ (TEMPLATES))).min(1),
  watermark: z.boolean(),
  freeChanges: z.number().int().min(0).max(20),
  activeReels: z.number().int().min(1).max(10),
});
export const Signup = z.strictObject({
  open: z.boolean(),
  freeCredits: z.number().int().min(0).max(100),
});
export const Sales = z.strictObject({ open: z.boolean() });

export async function getSettings() {
  const rows = await q('select key, value from settings');
  const all = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    features: /** @type {z.infer<typeof Features>} */ (all.features),
    signup: /** @type {z.infer<typeof Signup>} */ (all.signup),
    sales: /** @type {z.infer<typeof Sales>} */ (all.sales),
  };
}
/** @param {{features: object}} user */
export async function featuresFor(user) {
  return { ...(await getSettings()).features, ...user.features };
}
