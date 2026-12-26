import { sbAnon } from '@/lib/supabase/server';
import { later } from '@/lib/events';
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const { pin, op, collection, id, data } = await req.json().catch(() => ({}));
  const args = { p_slug: slug, p_pin: String(pin || ''), p_op: op, p_collection: collection || 'x', p_id: id ?? null, p_data: data ?? null };
  const sb = sbAnon();
  const secret = process.env.NAJM_CRON_SECRET || '';
  // najm_db_s is the same function behind the server secret (supabase/security_2026_12_26.sql), so the PIN can only be
  // tried through this route. Until that file is run the wrapper does not exist and the old function answers.
  let { data: r, error } = secret ? await sb.rpc('najm_db_s', { p_secret: secret, ...args }) : await sb.rpc('najm_db', args);
  if (secret && error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message || ''))) ({ data: r, error } = await sb.rpc('najm_db', args));
  if (error) {
    // a row that breaks the table's rules (set by the owner in Data > Fields and rules)
    const inv = /NAJM_INVALID:([^:]+):(\w+)/.exec(error.message);
    if (inv) return Response.json({ error: 'INVALID', field: inv[1], reason: inv[2] }, { status: 422 });
    return Response.json({ error: error.message.includes('unauthorized') ? 'PIN' : 'FAILED' }, { status: error.message.includes('unauthorized') ? 401 : 400 });
  }
  // wrong PIN and lock-out come back as values (not exceptions) so the failed attempt stays recorded
  const e = r && typeof r === 'object' && !Array.isArray(r) ? (r as { error?: string }).error : undefined;
  if (e === 'unauthorized') return Response.json({ error: 'PIN' }, { status: 401 });
  if (e === 'locked') return Response.json({ error: 'LOCKED' }, { status: 429 });
  // a new or changed row starts the site's "row in a table" workflows (after the response)
  if ((op === 'add' || op === 'update') && typeof collection === 'string' && !collection.startsWith('my_') && data && typeof data === 'object') {
    const rid = r && typeof r === 'object' && !Array.isArray(r) ? (r as { id?: unknown }).id ?? id : id;
    later(async () => {
      const { fireFlows } = await import('@/lib/flows');
      await fireFlows({ slug }, 'record', { ...(data as Record<string, unknown>), id: rid ?? null }, { collection, op, key: rid != null ? `rec:${collection}:${rid}:${op}:${op === 'update' ? Date.now() : ''}` : null });
    });
  }
  return Response.json({ result: r });
}
