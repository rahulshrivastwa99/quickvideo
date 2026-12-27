// Small sums and shapes with no screen in them, so they can be tested alone.

/** 75 becomes "1:15". */
export const clock = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;

/** +919876543210 becomes "+91 98765 43210". Anything else is left as it is. */
export const niceNumber = (v) => String(v || '').replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

/** What one reel costs in a pack, in whole rupees. */
export const perReel = (p) => Math.round(p.priceInr / p.credits);

/** The pack where a reel costs least. Nothing when there is no real difference to point at. */
export function bestPack(packs) {
  if (!packs || packs.length < 2) return null;
  const sorted = [...packs].sort((a, b) => a.priceInr / a.credits - b.priceInr / b.credits);
  return perReel(sorted[0]) < perReel(sorted[1]) ? sorted[0].id : null;
}

export const toFirst = (list, item) => [item, ...list.filter((x) => x !== item)];

/** Puts a good point in the first empty place, or takes it out when it is already there. */
export function togglePoint(points, word) {
  const at = points.findIndex((p) => p.trim() === word);
  if (at >= 0) return [...points.filter((_, i) => i !== at), ''];
  const free = points.findIndex((p) => !p.trim());
  return free < 0 ? points : points.map((p, i) => (i === free ? word : p));
}
