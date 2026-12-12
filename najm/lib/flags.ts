import { sbAnon } from '@/lib/supabase/server';

/** Switches the platform owner can turn on in the admin console to pause a part of Najm. */
export type Flag = 'builds_paused' | 'studio_paused' | 'mcp_paused' | 'imports_paused';

/** True when the switch is on. Any read error counts as off, so a database hiccup never blocks the product. */
export async function flagOn(key: Flag): Promise<boolean> {
  try { const { data, error } = await sbAnon().rpc('najm_flag_on', { p_key: key }); return !error && data === true; } catch { return false; }
}

export const pausedResponse = () => Response.json({ error: 'PAUSED', message: 'This part of Najm is paused for maintenance. Try again shortly.' }, { status: 503, headers: { 'retry-after': '300' } });
