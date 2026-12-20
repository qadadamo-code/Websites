import { sbAnon } from '@/lib/supabase/server';
import { gateEvidence, type GateChannel, type GateInfo, type GateInput, type GateResult } from '@/lib/qualityGate';

/**
 * Writes the gate's decision to the runtime log and to najm_gate_runs (schema v87), so the evidence outlives the log
 * window and Najm's admins can count it. A failed write never stops or fails the build.
 */
export async function recordGate(channel: GateChannel, info: GateInfo, g: GateInput, r: GateResult): Promise<void> {
  const e = gateEvidence(channel, info, g, r);
  console.log('najm gate ' + JSON.stringify(e));
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return;
  try {
    const { error } = await sbAnon().rpc('najm_gate_log', { p_secret: secret, p_project: info.project, p_e: e });
    if (error) console.error('najm gate log', error.message.slice(0, 160));
  } catch (x) { console.error('najm gate log', String((x as Error)?.message || x).slice(0, 160)); }
}
