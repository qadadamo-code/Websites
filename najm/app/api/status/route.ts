import { sbAnon } from '@/lib/supabase/server';
import { SUPABASE_URL } from '@/lib/env';

export const dynamic = 'force-dynamic';
type Check = { id: string; ok: boolean; ms: number };

async function timed(id: string, fn: () => Promise<boolean>): Promise<Check> {
  const t0 = Date.now();
  try {
    const ok = await Promise.race([fn(), new Promise<boolean>((r) => setTimeout(() => r(false), 8000))]);
    return { id, ok, ms: Date.now() - t0 };
  } catch { return { id, ok: false, ms: Date.now() - t0 }; }
}

/** Live health checks. Every value is measured at request time (cached 30s); nothing here is static. */
export async function GET() {
  const checks = await Promise.all([
    timed('db', async () => { const { error } = await sbAnon().rpc('najm_public_stats'); return !error; }),
    timed('auth', async () => (await fetch(SUPABASE_URL + '/auth/v1/health', { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '' }, cache: 'no-store' })).status < 500),
    timed('storage', async () => (await fetch(SUPABASE_URL + '/storage/v1/status', { cache: 'no-store' })).status < 500),
    timed('ai', async () => (await fetch('https://ai-gateway.vercel.sh/v1/models', { cache: 'no-store' })).ok),
  ]);
  // keep the result for the status history (the database keeps at most one sample every 4 minutes)
  const secret = process.env.NAJM_CRON_SECRET;
  if (secret) await sbAnon().rpc('najm_status_record', { p_secret: secret, p_checks: checks }).then(() => {}, () => {});
  // resource limits and stuck builds: opens or closes admin alerts (at most once every 4 minutes; absent before schema v69)
  if (secret) await sbAnon().rpc('najm_alert_sweep', { p_secret: secret }).then(() => {}, () => {});
  return Response.json({ at: new Date().toISOString(), checks }, { headers: { 'cache-control': 'public, s-maxage=30, stale-while-revalidate=30' } });
}
