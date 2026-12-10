import { sbServer } from '@/lib/supabase/server';
import { TLDS, domainPrice, parseDomain } from '@/lib/domains';

export const dynamic = 'force-dynamic';

type State = 'free' | 'taken' | 'unknown';
/** Registry lookup (RDAP): 404 means nobody holds the name, 200 means it is registered. Anything else is reported as unknown, never guessed. */
async function rdap(domain: string): Promise<State> {
  try {
    const r = await fetch('https://rdap.org/domain/' + domain, { headers: { accept: 'application/rdap+json' }, signal: AbortSignal.timeout(6000), cache: 'no-store' });
    return r.status === 404 ? 'free' : r.status === 200 ? 'taken' : 'unknown';
  } catch { return 'unknown'; }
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
    Promise.all(list.map((x) => rdap(`${name}.${x.tld}`))),
    s.from('najm_domains').select('domain').in('domain', list.map((x) => `${name}.${x.tld}`)),
  ]);
  const mine = new Set((held.data || []).map((d) => d.domain));
  return Response.json({ name, results: list.map((x, i) => ({ domain: `${name}.${x.tld}`, tld: x.tld, price: domainPrice(x.tld), state: mine.has(`${name}.${x.tld}`) ? 'taken' : states[i] })) });
}
