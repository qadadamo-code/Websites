import { sbServer, sbAnon } from '@/lib/supabase/server';
import { allowStrict } from '@/lib/rateLimit';
import { SECRET_NAME, SECRET_BASE, METHODS, secretUse, targetUrl, withKey } from '@/lib/secrets';
import { assertPublicUrl, pinnedFetch } from '@/lib/safeFetch';

export const dynamic = 'force-dynamic';

async function access(projectId: unknown) {
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,owner').eq('id', projectId).maybeSingle();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  if (p.owner !== auth.user.id && (await s.rpc('najm_member_edits', { p_project: p.id })).data !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  return { s, uid: auth.user.id, p };
}

/** GET ?project=: the project's secrets by name and settings. Values never leave the server. */
export async function GET(req: Request) {
  const c = await access(new URL(req.url).searchParams.get('project'));
  if (c instanceof Response) return c;
  const { data, error } = await c.s.rpc('najm_secrets_list', { p_project: c.p.id });
  if (error) return Response.json({ error: 'NOT_READY' }, { status: 503 });
  return Response.json({ secrets: data || [] });
}

/** POST {project, action: save|remove|test, name, value?, base_url, auth, param, methods, site_calls, path?}. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const c = await access(b.project);
  if (c instanceof Response) return c;
  const name = String(b.name || '').trim().toUpperCase();
  if (!SECRET_NAME.test(name)) return Response.json({ error: 'BAD_NAME' }, { status: 400 });
  if (!(await allowStrict('secrets:' + c.uid, 600, 40))) return Response.json({ error: 'RATE' }, { status: 429 });

  if (b.action === 'remove') {
    const { error } = await c.s.rpc('najm_secret_remove', { p_project: c.p.id, p_name: name });
    return Response.json({ ok: !error });
  }
  const cron = process.env.NAJM_CRON_SECRET;
  if (!cron) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });

  if (b.action === 'test') {
    // One request with the key, to check it works. Only the status comes back, never the reply's body.
    const sx = await secretUse({ project: c.p.id }, name);
    if (!sx) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    const u = targetUrl(sx.base_url, String(b.path || ''));
    if (!u) return Response.json({ error: 'BAD_PATH' }, { status: 400 });
    const headers: Record<string, string> = { 'user-agent': 'Najm/1.0', accept: 'application/json, text/plain, */*' };
    withKey(sx, u, headers);
    try {
      await assertPublicUrl(u.href);
      const r = await pinnedFetch(u, { method: 'GET', headers, signal: AbortSignal.timeout(10000) });
      try { await r.body?.cancel(); } catch { /* ignore */ }
      return Response.json({ ok: r.status >= 200 && r.status < 300, status: r.status });
    } catch (e) { return Response.json({ ok: false, error: /BLOCKED/.test(String((e as Error).message)) ? 'BLOCKED' : 'UNREACHABLE' }); }
  }

  if (b.action !== 'save') return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const base = String(b.base_url || '').trim().replace(/\/+$/, '');
  if (!SECRET_BASE.test(base) || base.length > 300) return Response.json({ error: 'BAD_URL' }, { status: 400 });
  try { await assertPublicUrl(base); } catch { return Response.json({ error: 'BAD_URL' }, { status: 400 }); }
  const auth = ['bearer', 'header', 'query'].includes(String(b.auth)) ? String(b.auth) : 'bearer';
  const param = String(b.param || '').trim();
  if (auth !== 'bearer' && !/^[A-Za-z0-9_-]{1,60}$/.test(param)) return Response.json({ error: 'BAD_PARAM' }, { status: 400 });
  if (auth === 'header' && /^(host|cookie|content-length|transfer-encoding|connection)$/i.test(param)) return Response.json({ error: 'BAD_PARAM' }, { status: 400 });
  const methods = Array.from(new Set((Array.isArray(b.methods) ? b.methods : ['GET']).map((m) => String(m).toUpperCase()))).filter((m) => (METHODS as readonly string[]).includes(m));
  if (!methods.length) methods.push('GET');
  const value = typeof b.value === 'string' && b.value.trim() ? b.value.trim() : null;
  if (value && (value.length < 4 || value.length > 4000 || /[\r\n]/.test(value))) return Response.json({ error: 'BAD_VALUE' }, { status: 400 });
  const { error } = await sbAnon().rpc('najm_secret_save', { p_secret: cron, p_project: c.p.id, p_name: name, p_value: value, p_base: base, p_auth: auth, p_param: auth === 'bearer' ? '' : param, p_methods: methods, p_site: b.site_calls === true, p_actor: c.uid });
  if (error) return Response.json({ error: /NAJM_LIMIT/.test(error.message) ? 'LIMIT' : /NAJM_INVALID/.test(error.message) ? 'BAD_VALUE' : 'FAILED' }, { status: 400 });
  return Response.json({ ok: true });
}
