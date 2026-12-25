import { createHash, randomBytes } from 'node:crypto';
import { sbServer } from '@/lib/supabase/server';
import { UUID } from '@/lib/inbox';
import { signToken } from '@/lib/siteAccount';
import { xAuthUrl, xReady } from '@/lib/inboxX';
import { appOrigin } from '@/lib/inboxOauth';

export const dynamic = 'force-dynamic';

/** GET ?project=: the owner (or an editor) starts connecting their X account. The browser keeps a one-time secret in
 * a cookie; X and the signed state only ever see its hash, so a stolen return address is useless without the browser. */
export async function GET(req: Request) {
  const project = new URL(req.url).searchParams.get('project') || '', origin = appOrigin(req);
  if (!UUID.test(project)) return new Response('Bad request', { status: 400 });
  const back = (e: string) => Response.redirect(`${origin}/p/${project}?tab=inbox&channel_error=${e}`, 302);
  if (!xReady()) return back('NOT_CONFIGURED');
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.redirect(`${origin}/login`, 302);
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return back('EDITORS_ONLY');
  const verifier = randomBytes(48).toString('base64url'), challenge = createHash('sha256').update(verifier).digest('base64url');
  const url = xAuthUrl(origin + '/api/inbox/oauth/x/cb', signToken('x-state', { p: project, u: auth.user.id, n: challenge }, 600), challenge);
  return new Response(null, { status: 302, headers: { location: url, 'set-cookie': `nj_oauth=${verifier}; Path=/api/inbox/oauth; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
}
