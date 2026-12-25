import { sbServer } from '@/lib/supabase/server';
import { allowStrict } from '@/lib/rateLimit';
import { later } from '@/lib/events';
import { UUID } from '@/lib/inbox';
import { inboxReady, runCampaigns } from '@/lib/inboxServer';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/** POST {project}: start sending the campaigns that are due now, without waiting for the five-minute scheduler.
 * The campaign itself is created by the signed-in owner or editor through the database; this only starts the sender. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { project?: unknown };
  const project = typeof b.project === 'string' && UUID.test(b.project) ? b.project : '';
  if (!project) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  if (!inboxReady()) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  if (!(await allowStrict('inboxcamp:' + auth.user.id, 600, 12))) return Response.json({ error: 'RATE' }, { status: 429 });
  later(() => runCampaigns(240_000));
  return Response.json({ ok: true });
}
