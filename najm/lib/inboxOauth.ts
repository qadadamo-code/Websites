// The Najm addresses a signed-in owner may be on. A sign-in with an outside service returns to the same one, because
// the owner's session lives on that address only.
const HOSTS = [(process.env.NEXT_PUBLIC_APP_HOST || 'najm.theplanetco.com').toLowerCase(), 'najm.theplanetco.com', 'asknajm.com', 'www.asknajm.com', 'najmbot.com', 'www.najmbot.com'];
export const OAUTH_HOSTS: readonly string[] = [...new Set(HOSTS)];

export function appOrigin(req: Request): string {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  return 'https://' + (OAUTH_HOSTS.includes(host) ? host : OAUTH_HOSTS[0]);
}
