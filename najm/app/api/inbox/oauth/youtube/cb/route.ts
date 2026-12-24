import { timingSafeEqual } from 'node:crypto';
import { sbAnon, sbServer } from '@/lib/supabase/server';
import { UUID } from '@/lib/inbox';
import { cookieFrom, readToken } from '@/lib/siteAccount';
import { googleExchange, youtubeReady, ytMine } from '@/lib/inboxYoutube';
import { appOrigin } from '@/lib/inboxOauth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** Google returns here after the owner answered. The link counts only when it carries the state this server signed for
 * this person and this browser; then the channel is saved with the renewal token, which never leaves the server. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, origin = appOrigin(req);
  const st = readToken<{ p: string; u: string; n: string }>('yt-state', q.get('state'));
  const project = st && UUID.test(String(st.p)) ? String(st.p) : '';
  const done = (qs: string) => new Response(null, { status: 302, headers: { location: project ? `${origin}/p/${project}?tab=inbox&${qs}` : `${origin}/dashboard`, 'set-cookie': 'nj_oauth=; Path=/api/inbox/oauth; Max-Age=0; HttpOnly; Secure; SameSite=Lax' } });
  const nonce = cookieFrom(req, 'nj_oauth') || '', want = String(st?.n || '');
  if (!st || !project || !want || nonce.length !== want.length || !timingSafeEqual(Buffer.from(nonce), Buffer.from(want))) return done('channel_error=EXPIRED');
  if (q.get('error')) return done('channel_error=DENIED');
  const code = q.get('code') || '', secret = process.env.NAJM_CRON_SECRET;
  if (!youtubeReady() || !secret || !/^[\w./-]{10,600}$/.test(code)) return done('channel_error=NOT_CONFIGURED');
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user || auth.user.id !== st.u) return done('channel_error=EXPIRED');
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return done('channel_error=EDITORS_ONLY');
  const tok = await googleExchange(code, origin + '/api/inbox/oauth/youtube/cb');
  if (!tok) return done('channel_error=YT_DENIED');
  const me = await ytMine(tok.access);
  if (!me) return done('channel_error=YT_NO_CHANNEL');
  // reading starts now: comments written before the channel was connected are not imported
  const { data, error } = await sbAnon().rpc('najm_inbox_channel_save', { p_secret: secret, p_project: project, p_kind: 'youtube', p_external: me.id, p_name: me.title, p_value: { refresh: tok.refresh, cursor: new Date().toISOString() } });
  const saved = data as { id?: string; error?: string } | null;
  if (error || !saved) return done('channel_error=NOT_READY');
  if (saved.error === 'TAKEN') return done('channel_error=TAKEN');
  return done('channel_ok=youtube');
}
