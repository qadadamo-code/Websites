import { createHash } from 'node:crypto';
import { sbAnon } from '@/lib/supabase/server';

/** The visitor's address, hashed with the server secret so no raw address is stored. */
export function visitorKey(req: Request): string {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
  return createHash('sha256').update((process.env.NAJM_CRON_SECRET || '') + '|' + ip).digest('hex').slice(0, 32);
}

/**
 * One hit on a shared limiter (najm_rate_hit). True = allowed.
 * If the limiter is unavailable (no secret, or the database function is missing), the request is allowed,
 * so a missing migration never takes a public feature down.
 */
export async function allow(key: string, windowSec: number, max: number): Promise<boolean> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return true;
  const { data, error } = await sbAnon().rpc('najm_rate_hit', { p_secret: secret, p_key: key, p_window_sec: windowSec, p_max: max });
  if (error) return true;
  return data !== false;
}
