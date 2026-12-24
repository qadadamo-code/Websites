import { randomBytes } from 'node:crypto';
import { sbServer } from '@/lib/supabase/server';
import { UUID } from '@/lib/inbox';
import { signToken } from '@/lib/siteAccount';
import { tiktokAuthUrl, tiktokReady } from '@/lib/inboxTiktok';
import { appOrigin } from '@/lib/inboxOauth';

export const dynamic = 'force-dynamic';

/** GET ?project=: the owner (or an editor) starts connecting their TikTok Business account. */
export async function GET(req: Request) {
  const project = new URL(req.url).searchParams.get('project') || '', origin = appOrigin(req);
  if (!UUID.test(project)) return new Response('Bad request', { status: 400 });
  const back = (e: string) => Response.redirect(`${origin}/p/${project}?tab=inbox&channel_error=${e}`, 302);
  if (!tiktokReady()) return back('NOT_CONFIGURED');
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.redirect(`${origin}/login`, 302);
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return back('EDITORS_ONLY');
  const nonce = randomBytes(18).toString('base64url');
  const url = tiktokAuthUrl(origin + '/api/inbox/oauth/tiktok/cb', signToken('tt-state', { p: project, u: auth.user.id, n: nonce }, 600));
  return new Response(null, { status: 302, headers: { location: url, 'set-cookie': `nj_oauth=${nonce}; Path=/api/inbox/oauth; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
}
