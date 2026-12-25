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

type Slot = { n: number; until: number };
const localSlots = new Map<string, Slot>();

/** One hit on a limiter kept in this server instance's memory. True = allowed. */
export function localHit(key: string, windowSec: number, max: number, now = Date.now()): boolean {
  if (localSlots.size > 5000) for (const [k, v] of localSlots) if (v.until <= now) localSlots.delete(k);
  const slot = localSlots.get(key);
  if (!slot || slot.until <= now) {
    localSlots.set(key, { n: 1, until: now + windowSec * 1000 });
    return max >= 1;
  }
  slot.n += 1;
  return slot.n <= max;
}

/**
 * The limiter for operations that spend money, call a model, send messages or touch secrets.
 * When the shared limiter is unavailable it does not open: it falls back to a limiter in this
 * instance's memory (weaker, because each instance counts alone, but never unlimited) and logs the fault.
 */
export async function allowStrict(key: string, windowSec: number, max: number): Promise<boolean> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) {
    console.error('najm rate limiter unavailable: secret missing, using the local limiter');
    return localHit(key, windowSec, max);
  }
  try {
    const { data, error } = await sbAnon().rpc('najm_rate_hit', { p_secret: secret, p_key: key, p_window_sec: windowSec, p_max: max });
    if (error) {
      console.error('najm rate limiter unavailable: ' + (error.message || 'error') + ', using the local limiter');
      return localHit(key, windowSec, max);
    }
    return data !== false;
  } catch {
    console.error('najm rate limiter unavailable: request failed, using the local limiter');
    return localHit(key, windowSec, max);
  }
}
