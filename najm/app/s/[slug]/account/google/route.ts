import { sbAnon } from '@/lib/supabase/server';
import { SITES_ORIGIN, SITES_WILDCARD } from '@/lib/env';
import { SLUG_RE, googleReady, signToken } from '@/lib/siteAccount';

export const dynamic = 'force-dynamic';
const SITES_HOST = (process.env.NEXT_PUBLIC_SITES_HOST || 'najm-six.vercel.app').toLowerCase();

/** Starts "Continue with Google" for a site's customer. Google always returns to one Najm address (/s/google.cb),
 *  which then hands the session back to the host the customer started from: the sites origin, the site's own
 *  subdomain, or its own domain (checked against the site's records). */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  if (!SLUG_RE.test(slug) || !googleReady()) return new Response('Not found', { status: 404 });
  const sb = sbAnon();
  const { data: on } = await sb.rpc('najm_site_accounts_enabled', { p_slug: slug });
  if (on !== true) return new Response('Not found', { status: 404 });
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  let ok = host === SITES_HOST || (!!SITES_WILDCARD && host === `${slug}.${SITES_WILDCARD}`);
  if (!ok && host) ok = (await sb.rpc('najm_site_by_host', { p_host: host })).data === slug;
  if (!ok) return new Response('Not found', { status: 404 });
  const state = signToken('g-state', { s: slug, h: host }, 600);
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!);
  u.searchParams.set('redirect_uri', SITES_ORIGIN + '/s/google.cb');
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', 'openid email profile');
  u.searchParams.set('state', state);
  u.searchParams.set('prompt', 'select_account');
  return Response.redirect(u.toString(), 302);
}
