import { sbAnon } from '@/lib/supabase/server';
import { waNotify, waReady } from '@/lib/wa';
import { sendHooks } from '@/lib/hooks';
import { later } from '@/lib/events';

/** Record a checked Paymob result once; when a payment is new, tell the owner on WhatsApp and send it to the project's webhooks. */
export async function settle(ref: string, success: boolean, amountCents: number, txn: string, method: string, paymobOrder: string) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return null;
  const sb = sbAnon();
  const { data } = await sb.rpc('najm_pay_mark', { p_secret: secret, p_ref: ref, p_success: success, p_amount_cents: Math.round(amountCents), p_txn: txn.slice(0, 60), p_method: method.slice(0, 40), p_order: paymobOrder.slice(0, 40) });
  if (data?.new) await announcePaid(ref, method);
  return data as { status: string; new: boolean } | null;
}

/** A payment that was just confirmed (Paymob or Stripe): the owner's WhatsApp alert, webhooks and workflows. */
export async function announcePaid(ref: string, method: string) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return;
  const sb = sbAnon();
  {
    const [{ data: o }, { data: h }] = await Promise.all([sb.rpc('najm_pay_status', { p_ref: ref }), sb.rpc('najm_pay_hmac', { p_secret: secret, p_ref: ref })]);
    const items = (o?.items || []) as { name: string; qty: number; price?: number }[];
    if (h?.slug) later(async () => {
      const { data: ev } = await sb.rpc('najm_pay_event', { p_secret: secret, p_ref: ref });
      const e = ev as { data: Record<string, unknown>; total: number } | null;
      await sendHooks({ slug: h.slug }, 'order', e?.data || { paid: true, ref, items, name: o?.name || null }, Number(e?.total ?? o?.total ?? 0));
      const { fireFlows } = await import('@/lib/flows');
      await fireFlows({ slug: h.slug }, 'payment', { ...(e?.data || {}), paid: true, ref, items, name: o?.name || null, method }, { key: 'pay:' + ref, total: Number(e?.total ?? o?.total ?? 0) });
    });
    if (waReady()) {
      const { data: ev0 } = await sb.rpc('najm_pay_event', { p_secret: secret, p_ref: ref });
      const checked = (ev0 as { data?: { verified?: boolean } } | null)?.data?.verified === true;
      const { data: rows } = await sb.rpc('najm_wa_owner_for_slug', { p_secret: secret, p_slug: h?.slug || '' });
      const lines = items.map((i) => `${i.qty} × ${i.name}`).join('\n');
      for (const r of (rows || []) as { phone: string; project_name: string }[]) {
        await waNotify(r.phone, `*نجم:* دفعة جديدة مؤكدة على ${r.project_name}\nالمبلغ: ${Number(o?.total || 0).toLocaleString('en-US')} ${o?.currency && o.currency !== 'EGP' ? o.currency : 'جنيه'}\n${checked ? '' : '⚠️ الأسعار في الطلب لم تطابق صفحتك، راجعها قبل التسليم.\n'}${o?.name ? 'اسم العميل كما كتبه: ' + o.name + '\n' : ''}${lines}`.trim());
      }
    }
  }
}

export async function hmacFor(ref: string): Promise<{ hmac: string | null; total: number; status: string; slug: string } | null> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return null;
  const { data } = await sbAnon().rpc('najm_pay_hmac', { p_secret: secret, p_ref: ref });
  return data || null;
}
