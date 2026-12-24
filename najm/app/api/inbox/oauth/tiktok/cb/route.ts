import { timingSafeEqual } from 'node:crypto';
import { sbAnon, sbServer } from '@/lib/supabase/server';
import { UUID } from '@/lib/inbox';
import { cookieFrom, readToken } from '@/lib/siteAccount';
import { tiktokAccount, tiktokExchange, tiktokHook, tiktokReady } from '@/lib/inboxTiktok';
import { appOrigin, OAUTH_HOSTS } from '@/lib/inboxOauth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** TikTok returns here after the business answered. Same checks as every sign-in return: the state this server signed
 * for this person and this browser. The tokens are saved on the server only. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, origin = appOrigin(req);
  const st = readToken<{ p: string; u: string; n: string }>('tt-state', q.get('state'));
  const project = st && UUID.test(String(st.p)) ? String(st.p) : '';
  const done = (qs: string) => new Response(null, { status: 302, headers: { location: project ? `${origin}/p/${project}?tab=inbox&${qs}` : `${origin}/dashboard`, 'set-cookie': 'nj_oauth=; Path=/api/inbox/oauth; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
  const nonce = cookieFrom(req, 'nj_oauth') || '', want = String(st?.n || '');
  if (!st || !project || !want || nonce.length !== want.length || !timingSafeEqual(Buffer.from(nonce), Buffer.from(want))) return done('channel_error=EXPIRED');
  if (q.get('error')) return done('channel_error=DENIED');
  const code = q.get('code') || q.get('auth_code') || '', secret = process.env.NAJM_CRON_SECRET;
  if (!tiktokReady() || !secret || !/^[\w.*!%-]{10,800}$/.test(code)) return done('channel_error=NOT_CONFIGURED');
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user || auth.user.id !== st.u) return done('channel_error=EXPIRED');
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return done('channel_error=EDITORS_ONLY');
  const tok = await tiktokExchange(code, origin + '/api/inbox/oauth/tiktok/cb');
  if (!tok) return done('channel_error=TT_DENIED');
  const name = await tiktokAccount(tok.access, tok.open_id);
  const { data, error } = await sbAnon().rpc('najm_inbox_channel_save', { p_secret: secret, p_project: project, p_kind: 'tiktok', p_external: tok.open_id, p_name: name, p_value: { access: tok.access, refresh: tok.refresh, exp: String(tok.exp) } });
  const saved = data as { id?: string; error?: string } | null;
  if (error || !saved) return done('channel_error=NOT_READY');
  if (saved.error === 'TAKEN') return done('channel_error=TAKEN');
  // one address for the whole app, always on Najm's main domain
  const hooked = await tiktokHook(`https://${OAUTH_HOSTS[0]}/api/inbox/hook/tiktok`);
  return done(hooked ? 'channel_ok=tiktok' : 'channel_error=TT_HOOK');
}
