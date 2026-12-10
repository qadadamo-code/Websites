import { sbAnon } from '@/lib/supabase/server';
import { waNotify, waReady } from '@/lib/wa';

/** Record a checked Paymob result once, and tell the owner on WhatsApp when a payment is new. */
export async function settle(ref: string, success: boolean, amountCents: number, txn: string, method: string) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return null;
  const sb = sbAnon();
  const { data } = await sb.rpc('najm_pay_mark', { p_secret: secret, p_ref: ref, p_success: success, p_amount_cents: Math.round(amountCents), p_txn: txn.slice(0, 60), p_method: method.slice(0, 40) });
  if (data?.new && waReady()) {
    const [{ data: o }, { data: h }] = await Promise.all([sb.rpc('najm_pay_status', { p_ref: ref }), sb.rpc('najm_pay_hmac', { p_secret: secret, p_ref: ref })]);
    const { data: rows } = await sb.rpc('najm_wa_owner_for_slug', { p_secret: secret, p_slug: h?.slug || '' });
    const lines = ((o?.items || []) as { name: string; qty: number }[]).map((i) => `${i.qty} × ${i.name}`).join('\n');
    for (const r of (rows || []) as { phone: string; project_name: string }[]) {
      await waNotify(r.phone, `*نجم:* دفعة جديدة مؤكدة على ${r.project_name}\nالمبلغ: ${Number(o?.total || 0).toLocaleString('en-US')} جنيه\n${o?.name ? 'العميل: ' + o.name + '\n' : ''}${lines}`.trim());
    }
  }
  return data as { status: string; new: boolean } | null;
}

export async function hmacFor(ref: string): Promise<{ hmac: string | null; total: number; status: string; slug: string } | null> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return null;
  const { data } = await sbAnon().rpc('najm_pay_hmac', { p_secret: secret, p_ref: ref });
  return data || null;
}
