import { sbServer } from '@/lib/supabase/server';
import { cleanBrowser, mergeReport, serverChecks } from '@/lib/sitecheck';

export const dynamic = 'force-dynamic';

type Body = { projectId?: string; target?: 'live' | 'draft'; hash?: string; runs?: unknown; ack?: boolean };

/**
 * POST: store one site test. The browser sends what it measured in its hidden frames and the hash of the code it
 * tested; the server re-runs its own checks on the saved code, merges both, and records the run.
 * GET ?project=<id>: the latest run for the current code, if any.
 */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Body;
  if (!b.projectId || !/^[0-9a-f-]{36}$/i.test(b.projectId)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,owner,html').eq('id', b.projectId).single();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const target = b.target === 'draft' ? 'draft' : 'live';
  let html = p.html || '';
  if (target === 'draft') {
    const { data: d } = await s.from('najm_drafts').select('html').eq('project_id', p.id).maybeSingle();
    html = d?.html || '';
  }
  if (!html) return Response.json({ error: 'NO_HTML' }, { status: 404 });
  const hash = await sha256(html);
  // the browser tested an older copy: ask it to test again
  if (b.hash && b.hash !== hash) return Response.json({ error: 'STALE', hash }, { status: 409 });
  const runs = cleanBrowser(b.runs);
  const report = mergeReport(html, runs);
  report.hash = hash;
  const serverCritical = serverChecks(html).filter((i) => i.level === 'critical').length;
  // only the owner can confirm publishing past browser-only problems
  const ack = b.ack === true && p.owner === auth.user.id && serverCritical === 0;
  const { error } = await s.rpc('najm_check_save', {
    p_secret: process.env.NAJM_CRON_SECRET || '', p_project: p.id, p_hash: hash, p_target: target,
    p_critical: report.critical, p_server_critical: serverCritical, p_warnings: report.warnings,
    p_report: report, p_ack: ack, p_by: auth.user.id,
  });
  if (error) console.error('najm check save', error.message);
  return Response.json({ ...report, serverCritical, ack, saved: !error });
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('project') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,html').eq('id', id).single();
  if (!p?.html) return Response.json({ last: null });
  const hash = await sha256(p.html);
  const { data: last } = await s.from('najm_site_checks').select('report,critical,server_critical,ack,created_at').eq('project_id', id).eq('html_hash', hash).eq('target', 'live').order('id', { ascending: false }).limit(1).maybeSingle();
  return Response.json({ hash, last: last || null });
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, '0')).join('');
}
