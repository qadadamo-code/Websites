import { sbAnon } from '@/lib/supabase/server';
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const { pin, op, collection, id, data } = await req.json().catch(() => ({}));
  const { data: r, error } = await sbAnon().rpc('najm_db', { p_slug: slug, p_pin: String(pin || ''), p_op: op, p_collection: collection || 'x', p_id: id ?? null, p_data: data ?? null });
  if (error) return Response.json({ error: error.message.includes('unauthorized') ? 'PIN' : 'FAILED' }, { status: error.message.includes('unauthorized') ? 401 : 400 });
  // wrong PIN and lock-out come back as values (not exceptions) so the failed attempt stays recorded
  const e = r && typeof r === 'object' && !Array.isArray(r) ? (r as { error?: string }).error : undefined;
  if (e === 'unauthorized') return Response.json({ error: 'PIN' }, { status: 401 });
  if (e === 'locked') return Response.json({ error: 'LOCKED' }, { status: 429 });
  return Response.json({ result: r });
}
