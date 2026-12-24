import { sbServer } from '@/lib/supabase/server';
import { TLDS, RDAP_BASE, domainPrice, domainState, parseDomain, type DomainState } from '@/lib/domains';

export const dynamic = 'force-dynamic';

const ask = async (url: string, accept: string): Promise<Response | null> => {
  try { return await fetch(url, { headers: { accept }, signal: AbortSignal.timeout(5000), cache: 'no-store' }); } catch { return null; }
};
/** Registry lookup (RDAP): 404 means nobody holds the name, 200 means it is registered. When the registry does not answer,
 * the name servers are asked; what they say is never shown as a sure "free". Anything else is reported as unknown, never guessed. */
async function lookup(domain: string, tld: string): Promise<DomainState> {
  const base = RDAP_BASE[tld];
  const reg = base ? (await ask(base + 'domain/' + domain, 'application/rdap+json'))?.status ?? null : null;
  if (reg === 404 || reg === 200) return domainState(reg, null, null);
  const red = (await ask('https://rdap.org/domain/' + domain, 'application/rdap+json'))?.status ?? null;
  if (red === 404 || red === 200) return domainState(reg, red, null);
  let dns: 'has' | 'none' | null = null;
  const r = await ask('https://cloudflare-dns.com/dns-query?type=NS&name=' + encodeURIComponent(domain), 'application/dns-json');
  if (r?.ok) { const j = (await r.json().catch(() => null)) as { Status?: number; Answer?: unknown[] } | null; dns = j?.Status === 3 ? 'none' : j?.Status === 0 && Array.isArray(j.Answer) && j.Answer.length ? 'has' : null; }
  if (dns === null) console.error('domain check', domain, 'registry', reg, 'redirect', red);
  return domainState(reg, red, dns);
}

/** GET ?name=myshop : availability and yearly price for each sold extension. Signed-in users only. */
export async function GET(req: Request) {
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { name, tld } = parseDomain(new URL(req.url).searchParams.get('name') || '');
  if (name.length < 2) return Response.json({ error: 'BAD_NAME' }, { status: 400 });
  const list = [...TLDS].sort((a, b) => (a.tld === tld ? -1 : b.tld === tld ? 1 : 0));
  const [states, held] = await Promise.all([
    Promise.all(list.map((x) => lookup(`${name}.${x.tld}`, x.tld))),
    s.from('najm_domains').select('domain').in('domain', list.map((x) => `${name}.${x.tld}`)),
  ]);
  const mine = new Set((held.data || []).map((d) => d.domain));
  return Response.json({ name, results: list.map((x, i) => ({ domain: `${name}.${x.tld}`, tld: x.tld, price: domainPrice(x.tld), state: mine.has(`${name}.${x.tld}`) ? 'taken' : states[i] })) });
}
