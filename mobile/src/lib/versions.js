/** True when version a is older than b. */
export function older(a, b) {
  const p = (v) =>
    String(v)
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}
