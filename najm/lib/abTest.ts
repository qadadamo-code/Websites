/** Headline A/B test verdict: a two-proportion z-test on actions per visit. A winner is named only with at least 100
 *  visits on each side, 10 actions between them, and 95% confidence, so an early lucky streak is not adopted. */
export type AbSide = { visits: number; acts: number };
export type AbVerdict = { winner: 'a' | 'b' | null; confidence: number; reason: 'few' | 'even' | 'clear' };

export function abVerdict(a: AbSide, b: AbSide): AbVerdict {
  const va = Math.max(0, a.visits), vb = Math.max(0, b.visits);
  const ca = Math.min(Math.max(0, a.acts), va), cb = Math.min(Math.max(0, b.acts), vb);
  if (va < 100 || vb < 100 || ca + cb < 10) return { winner: null, confidence: 0, reason: 'few' };
  const pa = ca / va, pb = cb / vb, p = (ca + cb) / (va + vb);
  const se = Math.sqrt(p * (1 - p) * (1 / va + 1 / vb));
  if (!se) return { winner: null, confidence: 0, reason: 'even' };
  const z = Math.abs(pa - pb) / se;
  const confidence = Math.min(99, Math.round((1 - 2 * (1 - normCdf(z))) * 100));
  if (z < 1.96) return { winner: null, confidence, reason: 'even' };
  return { winner: pb > pa ? 'b' : 'a', confidence, reason: 'clear' };
}

// standard normal CDF (Abramowitz–Stegun 7.1.26, error under 1.5e-7)
function normCdf(x: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
