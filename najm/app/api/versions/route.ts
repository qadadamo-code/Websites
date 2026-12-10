import { sbServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** GET ?project=ID lists versions; GET ?id=N returns one version's HTML (for preview). Owner-only via RLS. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const id = u.searchParams.get('id');
  if (id) {
    const { data } = await s.from('najm_versions').select('html').eq('id', Number(id)).single();
    if (!data) return new Response('Not found', { status: 404 });
    return new Response(data.html, { headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff', 'content-disposition': 'attachment', 'cache-control': 'no-store' } });
  }
  const project = u.searchParams.get('project') || '';
  const { data, error } = await s.from('najm_versions').select('id,label,kind,created_at').eq('project_id', project).order('created_at', { ascending: false }).limit(60);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ versions: data || [] });
}

/** POST {versionId}: makes that version the current site (free) and records the restore as a new version. */
export async function POST(req: Request) {
  const { versionId } = (await req.json()) as { versionId?: number };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: v } = await s.from('najm_versions').select('id,project_id,html,label,created_at').eq('id', Number(versionId)).single();
  if (!v) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { data: p } = await s.from('najm_projects').select('id,building_since').eq('id', v.project_id).eq('owner', auth.user.id).single();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.building_since && Date.now() - new Date(p.building_since).getTime() < 15 * 60_000) return Response.json({ error: 'BUSY' }, { status: 409 });
  const { error } = await s.from('najm_projects').update({ html: v.html, updated_at: new Date().toISOString() }).eq('id', p.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const when = new Date(v.created_at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  await s.from('najm_versions').insert({ project_id: p.id, owner: auth.user.id, html: v.html, label: `استعادة نسخة ${when}: ${v.label}`.slice(0, 160), kind: 'restore' });
  return Response.json({ ok: true, html: v.html });
}
