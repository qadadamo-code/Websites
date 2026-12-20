import { sbAnon } from '@/lib/supabase/server';
import { visitorKey, allowStrict } from '@/lib/rateLimit';

/** POST {ref, phone, items: [{key, qty}], reason}: the customer asks to return items from a delivered order.
 *  The database checks the phone on the order, the store's return window and that the items were bought. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  await params;
  const b = await req.json().catch(() => null) as { ref?: string; phone?: string; items?: { key?: string; qty?: number }[]; reason?: string } | null;
  const ref = String(b?.ref || '');
  if (!/^nj[a-z0-9]{10,20}$/.test(ref)) return Response.json({ error: 'REF' }, { status: 400 });
  if (!(await allowStrict('ret:' + visitorKey(req), 3600, 8)) || !(await allowStrict('ret:' + ref, 3600, 5))) return Response.json({ error: 'RATE' }, { status: 429 });
  const items = (Array.isArray(b?.items) ? b!.items : []).slice(0, 40).map((i) => ({ key: String(i?.key || '').slice(0, 160), qty: Math.max(0, Math.min(999, Math.floor(Number(i?.qty) || 0))) })).filter((i) => i.key && i.qty > 0);
  const { data, error } = await sbAnon().rpc('najm_return_request', { p_ref: ref, p_phone: String(b?.phone || '').slice(0, 30), p_items: items, p_reason: String(b?.reason || '').slice(0, 600) });
  if (error) return Response.json({ error: 'FAILED' }, { status: 500 });
  const e = (data as { error?: string } | null)?.error;
  return e ? Response.json({ error: e.toUpperCase() }, { status: 409 }) : Response.json({ ok: true });
}
