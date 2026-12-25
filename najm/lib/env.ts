// Public Supabase config (publishable key is safe to ship to the browser).
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://fxgljuswxeovwimfokml.supabase.co';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_l9G4Rf4BwKtJfXjLbqtzoA_lerUfKHZ';
// Published sites live on their own origin, separate from the app (see middleware.ts).
export const SITES_ORIGIN = 'https://' + (process.env.NEXT_PUBLIC_SITES_HOST || 'najm-six.vercel.app');
export const WHATSAPP = '201203101104';
export const MODEL = process.env.NAJM_MODEL || 'anthropic/claude-sonnet-5.5';
// Each published site can get its own origin: <slug>.<NEXT_PUBLIC_SITES_WILDCARD> (for example kunafa.najmbot.com).
// Separate origins keep one site's code away from another site's visitor accounts. Needs a wildcard domain on the
// Vercel project; until NEXT_PUBLIC_SITES_WILDCARD is set, sites stay at SITES_ORIGIN/s/<slug>.
export const SITES_WILDCARD = (process.env.NEXT_PUBLIC_SITES_WILDCARD || '').toLowerCase().replace(/^\*\./, '').trim();
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
export const RESERVED_SITE_LABELS = new Set(['www', 'api', 'app', 'admin', 'mail', 'review', 's', 'static', 'assets', 'cdn', 'najm']);
/** Can this slug be a subdomain of the sites domain? */
export function subdomainSlug(slug: string) { return !!SITES_WILDCARD && LABEL.test(slug) && !RESERVED_SITE_LABELS.has(slug); }
/**
 * The public address of a published site, with an optional path such as '/account'. On its own subdomain the
 * home page is the bare origin and other pages keep their /s/<slug> path, so cookies scoped to it still apply.
 */
export function siteUrl(slug: string, path = '') {
  return subdomainSlug(slug) ? `https://${slug}.${SITES_WILDCARD}${path ? `/s/${slug}${path}` : ''}` : `${SITES_ORIGIN}/s/${slug}${path}`;
}
