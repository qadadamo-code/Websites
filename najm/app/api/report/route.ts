import { sbServer } from '@/lib/supabase/server';
import { aiReport } from '@/lib/report';

export const maxDuration = 60;

export async function POST(req: Request) {
  const { projectId, period } = (await req.json()) as { projectId: string; period?: 'day' | 'week' };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,name,memory').eq('id', projectId).eq('owner', auth.user.id).single();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const per = period === 'week' ? 'week' : 'day';
  const since = new Date(Date.now() - (per === 'week' ? 7 : 1) * 864e5).toISOString();
  const { data: ev } = await s.from('najm_events').select('type,data,total,created_at').eq('project_id', p.id).gte('created_at', since).order('id').limit(2000);
  const r = await aiReport(p.name, p.memory, ev || [], per);
  await s.from('najm_reports').insert({ project_id: p.id, owner: auth.user.id, period: per, body: r.body, stats: r.stats });
  return Response.json(r);
}
