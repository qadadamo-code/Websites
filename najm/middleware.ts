import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_KEY } from './lib/env';

const OWN = /(^|\.)(theplanetco|asknajm|najmbot)\.com$|\.vercel\.app$|^localhost$|^127\.0\.0\.1$/;
const APP = /^\/(dashboard|p|build|billing|admin|account|api)(\/|$)/;
const hosts = new Map<string, { slug: string | null; at: number }>();
/** A customer's own domain: which published site does it show? Cached for a minute. */
async function siteFor(host: string): Promise<string | null> {
  const hit = hosts.get(host);
  if (hit && Date.now() - hit.at < 60_000) return hit.slug;
  let slug: string | null = null;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/najm_site_by_host', { method: 'POST', headers: { apikey: SUPABASE_KEY, authorization: 'Bearer ' + SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ p_host: host }), signal: AbortSignal.timeout(4000) });
    if (r.ok) { const j = await r.json(); slug = typeof j === 'string' && j ? j : null; } else return hit?.slug ?? null;
  } catch { return hit?.slug ?? null; }
  hosts.set(host, { slug, at: Date.now() });
  return slug;
}

// Published customer sites contain code written by customers. They are served from their own origin
// (SITES_HOST), never from the app origin, so that code cannot read an app session or call the app as a signed-in user.
const SITES_HOST = (process.env.NEXT_PUBLIC_SITES_HOST || 'najm-six.vercel.app').toLowerCase();
const APP_HOST = (process.env.NEXT_PUBLIC_APP_HOST || 'najm.theplanetco.com').toLowerCase();
const SITE_PATH = /^\/(s\/|api\/(track|agent|db|img|pay)(\/|$))/;
const FILE = /\.[a-z0-9]{2,5}$/i;

export async function middleware(req: NextRequest) {
  const host = (req.headers.get('host') || '').toLowerCase().replace(/:\d+$/, '');
  const path = req.nextUrl.pathname;
  if (host === SITES_HOST) {
    // The sites origin serves published sites and their public APIs only. Everything else belongs to the app origin.
    if (!SITE_PATH.test(path) && !FILE.test(path)) return NextResponse.redirect(new URL(path + req.nextUrl.search, 'https://' + APP_HOST), 308);
    // x-najm-domain is set by this middleware for customer domains only; a visitor's own copy is dropped.
    const clean = new Headers(req.headers); clean.delete('x-najm-domain');
    const out = NextResponse.next({ request: { headers: clean } });
    // An old app session on this origin must not stay readable by site code.
    for (const c of req.cookies.getAll()) if (c.name.startsWith('sb-')) out.cookies.set(c.name, '', { maxAge: 0, path: '/' });
    return out;
  }
  if (host && OWN.test(host) && !/^(localhost|127\.0\.0\.1)$/.test(host) && path.startsWith('/s/')) {
    return NextResponse.redirect(new URL(path + req.nextUrl.search, 'https://' + SITES_HOST), 308);
  }
  if (host && !OWN.test(host)) {
    // Customer domain: the home page is their site; site assets and APIs pass; every other Najm page goes back to their home.
    const blogPath = /^\/(blog(\/[^/]+)?\/?|sitemap\.xml)$/.test(path);
    if (!blogPath && (SITE_PATH.test(path) || FILE.test(path))) return NextResponse.next();
    const slug = await siteFor(host);
    if (!slug) return new NextResponse('Site not found', { status: 404 });
    if (path === '/') return NextResponse.rewrite(new URL('/s/' + slug, req.url));
    if (blogPath) {
      // The site's blog and sitemap on its own domain: links inside them stay on this domain.
      const headers = new Headers(req.headers); headers.set('x-najm-domain', '1');
      return NextResponse.rewrite(new URL('/s/' + slug + path.replace(/\/$/, ''), req.url), { request: { headers } });
    }
    return NextResponse.redirect(new URL('/', req.url));
  }
  if (!APP.test(path)) return NextResponse.next();
  let res = NextResponse.next({ request: req });
  const s = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await s.auth.getUser();
  // Two-step verification: an account with a verified authenticator whose session has not passed the code step
  // (aal1) is not signed in yet, for app pages and for the app's APIs alike. /api/otp serves the sign-in screen
  // itself and checks the code step on its own for linking a phone.
  if (user && path !== '/api/otp' && (user.factors || []).some((f) => f.status === 'verified')) {
    const { data: { session } } = await s.auth.getSession();
    if (jwtAal(session?.access_token) !== 'aal2') {
      if (path.startsWith('/api/')) return Response.json({ error: 'MFA_REQUIRED' }, { status: 401 }) as unknown as NextResponse;
      const to = new URL('/login', req.url);
      to.searchParams.set('mfa', '1'); to.searchParams.set('next', path + req.nextUrl.search);
      const out = NextResponse.redirect(to);
      res.cookies.getAll().forEach((c) => out.cookies.set(c));
      return out;
    }
  }
  return res;
}
/** The assurance level claim of a session token (already checked by getUser above). */
function jwtAal(token?: string | null): string | null {
  try {
    const part = (token || '').split('.')[1]; if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=')));
    return typeof json.aal === 'string' ? json.aal : null;
  } catch { return null; }
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
