// Models that just went silent (no word and no thinking for too long) are tried after the others for a while, so the
// next request on this server does not wait on the same silent model again. The last model of a chain stays last:
// it is the safety net and is never dropped for slowness.

const silentAt = new Map<string, number>();
const COOL_MS = 20 * 60_000;

export function markSilent(model: string) { silentAt.set(model, Date.now()); }
export function markAlive(model: string) { silentAt.delete(model); }

/** The chain with models that went silent in the last 20 minutes moved behind the others, keeping the last model last. */
export function healthyFirst(chain: string[]): string[] {
  if (chain.length < 3) return chain;
  const now = Date.now();
  const cool = (m: string) => (silentAt.get(m) || 0) > now - COOL_MS;
  const body = chain.slice(0, -1);
  return [...body.filter((m) => !cool(m)), ...body.filter(cool), chain[chain.length - 1]];
}
