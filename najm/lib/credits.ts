import type { SupabaseClient } from '@supabase/supabase-js';

export function planActive(plan: string | null | undefined, exp: string | null | undefined) {
  return !plan || plan === 'free' || !exp || new Date(exp).getTime() > Date.now();
}

// Returns an error Response when the user can't spend `cost` credits, otherwise null.
export async function creditGuard(s: SupabaseClient, uid: string, cost: number): Promise<Response | null> {
  const { data: p } = await s.from('najm_profiles').select('credits,plan,plan_expires_at').eq('id', uid).single();
  if (!p) return Response.json({ error: 'NO_CREDITS', credits: 0 }, { status: 402 });
  if (!planActive(p.plan, p.plan_expires_at)) return Response.json({ error: 'EXPIRED', credits: p.credits }, { status: 402 });
  if (p.credits < cost) return Response.json({ error: 'NO_CREDITS', credits: p.credits }, { status: 402 });
  return null;
}
