import { sbServer } from '@/lib/supabase/server';
import { cleanBrain, keepHistory } from '@/lib/brain';
import { directionById } from '@/lib/directions';

export const dynamic = 'force-dynamic';

/**
 * The project's standing requirements and design direction, which Najm checks on every build and edit.
 * GET ?project=: members of the project may read them. PUT {projectId, reqs, dir}: the owner and editor members save them.
 */
async function load(projectId: string | null) {
  if (!projectId || !/^[0-9a-f-]{36}$/i.test(projectId)) return { err: Response.json({ error: 'BAD_INPUT' }, { status: 400 }) };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return { err: Response.json({ error: 'AUTH' }, { status: 401 }) };
  const { data: p } = await s.from('najm_projects').select('id,owner,brain,building_since').eq('id', projectId).single();
  if (!p) return { err: Response.json({ error: 'NOT_FOUND' }, { status: 404 }) };
  const canEdit = p.owner === auth.user.id || (await s.rpc('najm_member_edits', { p_project: p.id })).data === true;
  return { s, p, canEdit };
}

export async function GET(req: Request) {
  const r = await load(new URL(req.url).searchParams.get('project'));
  if ('err' in r) return r.err;
  const b = cleanBrain(r.p.brain);
  return Response.json({ reqs: b.reqs || [], dir: b.dir || null, links: b.links || [], logos: b.logos || [], hist: b.hist || [], canEdit: r.canEdit });
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { projectId?: string; reqs?: unknown; dir?: unknown };
  const r = await load(body.projectId || null);
  if ('err' in r) return r.err;
  if (!r.canEdit) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  // a build reads and rewrites the list when it starts; saving while one runs could be overwritten
  if (r.p.building_since && Date.now() - new Date(r.p.building_since).getTime() < 10 * 60_000) return Response.json({ error: 'BUSY' }, { status: 409 });
  if (!Array.isArray(body.reqs) || body.reqs.length > 24) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const brain = cleanBrain(r.p.brain);
  const prev = brain.reqs;
  brain.reqs = cleanBrain({ reqs: body.reqs.map((x) => String(x ?? '').replace(/\s+/g, ' ')) }).reqs || [];
  keepHistory(brain, prev, 'owner');
  if (body.dir === null || body.dir === '') delete brain.dir;
  else if (body.dir !== undefined) { if (!directionById(body.dir)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 }); brain.dir = String(body.dir); }
  const { error } = await r.s.from('najm_projects').update({ brain }).eq('id', r.p.id);
  if (error) return Response.json({ error: 'FAILED' }, { status: 500 });
  return Response.json({ ok: true, reqs: brain.reqs, dir: brain.dir || null, hist: brain.hist || [] });
}
