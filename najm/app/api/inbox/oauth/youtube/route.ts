import { randomBytes } from 'node:crypto';
import { sbServer } from '@/lib/supabase/server';
import { UUID } from '@/lib/inbox';
import { signToken } from '@/lib/siteAccount';
import { YT_SCOPE, youtubeReady } from '@/lib/inboxYoutube';
import { appOrigin } from '@/lib/inboxOauth';

export const dynamic = 'force-dynamic';

/** GET ?project=: the owner (or an editor) starts connecting their YouTube channel. They are sent to Google, which asks
 * them to allow Najm to read and answer comments, and returns them to the address below on the same Najm domain. */
export async function GET(req: Request) {
  const project = new URL(req.url).searchParams.get('project') || '', origin = appOrigin(req);
  if (!UUID.test(project)) return new Response('Bad request', { status: 400 });
  const back = (e: string) => Response.redirect(`${origin}/p/${project}?tab=inbox&channel_error=${e}`, 302);
  if (!youtubeReady()) return back('NOT_CONFIGURED');
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.redirect(`${origin}/login`, 302);
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return back('EDITORS_ONLY');
  const nonce = randomBytes(18).toString('base64url');
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!);
  u.searchParams.set('redirect_uri', origin + '/api/inbox/oauth/youtube/cb');
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', YT_SCOPE);
  u.searchParams.set('access_type', 'offline');
  u.searchParams.set('prompt', 'consent');
  u.searchParams.set('state', signToken('yt-state', { p: project, u: auth.user.id, n: nonce }, 600));
  return new Response(null, { status: 302, headers: { location: u.toString(), 'set-cookie': `nj_oauth=${nonce}; Path=/api/inbox/oauth; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
}
