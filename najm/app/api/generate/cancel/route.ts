import { sbServer } from '@/lib/supabase/server';

/** Stop a running build or edit. The running job watches building_since and stops within a few seconds. */
export async function POST(req: Request) {
  const { projectId } = await req.json().catch(() => ({}));
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: 'BAD_REQUEST' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  // Row level security decides who may touch the project: its owner or an invited member.
  const { data, error } = await s.from('najm_projects').update({ building_since: null }).eq('id', projectId).not('building_since', 'is', null).select('id');
  if (error) return Response.json({ error: 'FAILED' }, { status: 500 });
  return Response.json({ ok: true, stopped: !!data?.length });
}
