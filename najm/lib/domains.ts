// Domain sales inside Najm (owner decision 2026-12-10): registrar cost + a fixed 250 EGP per year.
// The order is paid by transfer and reviewed by an admin, who registers the domain and connects it to the site.

/** Yearly registrar cost in USD (Vercel Domains, read 2026-12-10). Where the first year is discounted, the renewal price is used, so every year costs the same. */
export const TLDS: { tld: string; usd: number }[] = [
  { tld: 'com', usd: 11.9 }, { tld: 'net', usd: 13.5 }, { tld: 'org', usd: 10.99 }, { tld: 'xyz', usd: 14.29 },
  { tld: 'app', usd: 15 }, { tld: 'dev', usd: 13 }, { tld: 'me', usd: 20 }, { tld: 'info', usd: 22 },
  { tld: 'online', usd: 27 }, { tld: 'site', usd: 27 }, { tld: 'co', usd: 29.99 }, { tld: 'store', usd: 44 },
];
export const DOMAIN_FEE = 250;
/** EGP per USD used for domain prices. Set NEXT_PUBLIC_USD_EGP to follow the market. */
export const USD_EGP = Number(process.env.NEXT_PUBLIC_USD_EGP) || 56;

export function domainPrice(tld: string): number | null {
  const x = TLDS.find((y) => y.tld === tld.toLowerCase());
  return x ? Math.ceil((x.usd * USD_EGP) / 10) * 10 + DOMAIN_FEE : null;
}
/** "My Shop.com" -> { name: 'my-shop', tld: 'com' }. Latin letters, digits and hyphens only. */
export function parseDomain(input: string): { name: string; tld: string | null } {
  const s = input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  const parts = s.split('.');
  const tld = parts.length > 1 && TLDS.some((y) => y.tld === parts[parts.length - 1]) ? parts.pop()! : null;
  const name = parts.join('-').replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63);
  return { name, tld };
}
export const validDomain = (d: string) => { const m = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.([a-z]{2,10})$/.exec(d); return !!m && m[1].length >= 2 && TLDS.some((y) => y.tld === m[2]); };

/** Each registry's own lookup address (IANA RDAP bootstrap, read 2026-12-24). Asking the registry directly avoids the
 * shared redirect service, which refuses a burst of twelve questions from one server. */
export const RDAP_BASE: Record<string, string> = {
  com: 'https://rdap.verisign.com/com/v1/', net: 'https://rdap.verisign.com/net/v1/', org: 'https://rdap.publicinterestregistry.org/rdap/',
  xyz: 'https://rdap.centralnic.com/xyz/', app: 'https://pubapi.registry.google/rdap/', dev: 'https://pubapi.registry.google/rdap/',
  info: 'https://rdap.identitydigital.services/rdap/', online: 'https://rdap.radix.host/rdap/', site: 'https://rdap.radix.host/rdap/', store: 'https://rdap.radix.host/rdap/',
};
export type DomainState = 'free' | 'taken' | 'likely' | 'unknown';
/** One answer from several sources, most trusted first: the registry, then the redirect service, then the name servers.
 * A name with name servers is registered. A name the DNS does not know is only LIKELY free, and is shown as such. */
export function domainState(registry: number | null, redirect: number | null, dns: 'has' | 'none' | null): DomainState {
  for (const st of [registry, redirect]) { if (st === 404) return 'free'; if (st === 200) return 'taken'; }
  return dns === 'has' ? 'taken' : dns === 'none' ? 'likely' : 'unknown';
}
