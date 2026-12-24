import { createHash, timingSafeEqual } from 'node:crypto';
import { sbAnon, sbServer } from '@/lib/supabase/server';
import { UUID } from '@/lib/inbox';
import { cookieFrom, readToken } from '@/lib/siteAccount';
import { xCursorNow, xExchange, xMe, xReady } from '@/lib/inboxX';
import { appOrigin } from '@/lib/inboxOauth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** X returns here after the owner answered. The state must be the one this server signed for this person, and the
 * browser must still hold the one-time secret whose hash is inside it. Tokens are saved on the server only. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, origin = appOrigin(req);
  const st = readToken<{ p: string; u: string; n: string }>('x-state', q.get('state'));
  const project = st && UUID.test(String(st.p)) ? String(st.p) : '';
  const done = (qs: string) => new Response(null, { status: 302, headers: { location: project ? `${origin}/p/${project}?tab=inbox&${qs}` : `${origin}/dashboard`, 'set-cookie': 'nj_oauth=; Path=/api/inbox/oauth; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
  const verifier = cookieFrom(req, 'nj_oauth') || '', want = Buffer.from(String(st?.n || ''));
  const got = Buffer.from(verifier ? createHash('sha256').update(verifier).digest('base64url') : '');
  if (!st || !project || !want.length || got.length !== want.length || !timingSafeEqual(got, want)) return done('channel_error=EXPIRED');
  if (q.get('error')) return done('channel_error=DENIED');
  const code = q.get('code') || '', secret = process.env.NAJM_CRON_SECRET;
  if (!xReady() || !secret || !/^[\w.-]{10,800}$/.test(code)) return done('channel_error=NOT_CONFIGURED');
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user || auth.user.id !== st.u) return done('channel_error=EXPIRED');
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return done('channel_error=EDITORS_ONLY');
  const tok = await xExchange(code, origin + '/api/inbox/oauth/x/cb', verifier);
  const me = tok ? await xMe(tok.access) : null;
  if (!tok || !me) return done('channel_error=X_DENIED');
  const now = xCursorNow();
  const { data, error } = await sbAnon().rpc('najm_inbox_channel_save', { p_secret: secret, p_project: project, p_kind: 'x', p_external: me.id, p_name: me.name, p_value: { access: tok.access, refresh: tok.refresh, exp: String(tok.exp), mcur: now, dcur: now } });
  const saved = data as { id?: string; error?: string } | null;
  if (error || !saved) return done('channel_error=NOT_READY');
  return done(saved.error === 'TAKEN' ? 'channel_error=TAKEN' : 'channel_ok=x');
}
