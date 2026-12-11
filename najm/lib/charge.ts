import type { SupabaseClient } from '@supabase/supabase-js';
import { sbAnon } from '@/lib/supabase/server';

// Stars for one request are charged once: the same key never charges twice (a retry, a second tap, or a stop that
// arrives as the work finishes), and the whole cost goes in one transaction or not at all. When the work fails after
// the charge, the server gives the stars back.

export const chargeKey = (kind: string) => `${kind}:${crypto.randomUUID()}`;

/** Charges the signed-in user (or, for a member who edits, the project's owner). Returns false when nothing was charged. */
export async function charge(s: SupabaseClient, projectId: string | null, cost: number, reason: string, key: string): Promise<boolean> {
  if (cost <= 0) return true;
  const { data, error } = await s.rpc('najm_charge', { p_project: projectId, p_cost: Math.round(cost), p_reason: reason.slice(0, 200), p_key: key });
  if (error) { console.error('najm charge', error.message.slice(0, 200)); return false; }
  return !!(data as { ok?: boolean } | null)?.ok;
}

/** Gives back the stars of a charge whose work then failed (within an hour of the charge, once). */
export async function refund(userId: string, key: string, why: string): Promise<number> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return 0;
  const { data, error } = await sbAnon().rpc('najm_charge_refund', { p_secret: secret, p_user: userId, p_key: key, p_why: why.slice(0, 60) });
  if (error) { console.error('najm refund', error.message.slice(0, 200)); return 0; }
  return Number(data) || 0;
}
