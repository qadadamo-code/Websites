import { verifyCallback } from '@/lib/paymob';
import { hmacFor, settle } from '@/lib/payServer';

/**
 * Paymob's "transaction processed" callback for payments inside published sites.
 * The order reference comes back as obj.order.merchant_order_id; the HMAC is checked with that site's own secret.
 */
export async function POST(req: Request) {
  const hmac = new URL(req.url).searchParams.get('hmac') || '';
  const body = await req.json().catch(() => null) as { type?: string; obj?: Record<string, unknown> } | null;
  const obj = body?.obj;
  if (!obj || body?.type !== 'TRANSACTION' || !hmac) return Response.json({ ok: true });
  const order = (obj.order || {}) as Record<string, unknown>;
  const ref = String(order.merchant_order_id || obj.merchant_order_id || '');
  if (!/^nj[a-z0-9]{10,20}$/.test(ref)) return Response.json({ ok: true });
  const k = await hmacFor(ref);
  if (!k?.hmac || !verifyCallback(obj, hmac, k.hmac)) return Response.json({ ok: false }, { status: 401 });
  const ok = obj.success === true && obj.pending !== true && obj.is_voided !== true && obj.is_refunded !== true;
  const src = (obj.source_data || {}) as Record<string, unknown>;
  await settle(ref, ok, Number(obj.amount_cents || 0), String(obj.id || ''), String(src.type || src.sub_type || ''), String(order.id ?? ''));
  return Response.json({ ok: true });
}
