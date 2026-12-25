import { sbAnon } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const str = (m: Record<string, unknown>, k: string, n: number) => (typeof m[k] === 'string' ? String(m[k]).trim().slice(0, n) : '');

/** A printable invoice for a paid or cash-on-delivery order, reached by its long random order reference. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; ref: string }> }) {
  const { slug, ref } = await params;
  if (!/^nj[a-z0-9]{10,20}$/.test(ref)) return new Response('Not found', { status: 404 });
  const sb = sbAnon();
  const [{ data: o }, { data: brain }] = await Promise.all([sb.rpc('najm_pay_status', { p_ref: ref }), sb.rpc('najm_site_brain', { p_slug: slug.toLowerCase() })]);
  if (!o || o.slug !== slug.toLowerCase() || (o.status !== 'paid' && o.status !== 'cod')) return new Response('Not found', { status: 404 });
  const m = ((Array.isArray(brain) ? brain[0] : brain)?.memory || {}) as Record<string, unknown>;
  const cur = esc(o.currency || 'EGP');
  const fmt = (n: unknown) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const items = (o.items || []) as { name: string; price: number; qty: number; variant?: string }[];
  const rows = items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.name)}${i.variant ? ` <small>(${esc(i.variant)})</small>` : ''}</td><td>${i.qty}</td><td dir="ltr">${fmt(i.price)}</td><td dir="ltr">${fmt(i.price * i.qty)}</td></tr>`).join('');
  const line = (label: string, v: unknown, neg = false) => `<tr><td colspan="4">${label}</td><td dir="ltr">${neg ? '-' : ''}${fmt(v)}</td></tr>`;
  const date = new Date(o.paid_at || o.created_at).toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' });
  const phone = str(m, 'phone', 30) || str(m, 'whatsapp', 30), address = str(m, 'address', 200), taxId = str(m, 'tax_id', 40);
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>فاتورة #${esc(ref.slice(2, 10).toUpperCase())} · ${esc(o.site)}</title>
<style>*{box-sizing:border-box}body{margin:0;background:#F3F1F8;font-family:"IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;color:#1A0B3D;padding:24px}
.inv{max-width:760px;margin:0 auto;background:#fff;border-radius:16px;padding:36px;box-shadow:0 10px 40px rgba(26,11,61,.08)}
.hd{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;border-bottom:2px solid #1A0B3D;padding-bottom:18px}h1{margin:0;font-size:26px}.mu{color:#6B6283;font-size:13px;line-height:1.8}
.pt{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;margin:22px 0}.pt b{display:block;margin-bottom:4px}
table{width:100%;border-collapse:collapse;font-size:14px}th{background:#F6F4FB;text-align:start;padding:10px;font-weight:700}td{padding:10px;border-bottom:1px solid #EEE9F7}td small{color:#8A82A0}
tfoot td{border:0;padding:6px 10px}tfoot tr:last-child td{font-weight:800;font-size:18px;border-top:2px solid #1A0B3D;padding-top:12px}
.ft{margin-top:24px;color:#8A82A0;font-size:12px;text-align:center}.pr{display:block;margin:0 auto 16px;max-width:760px;text-align:end}.pr button{border:0;background:#FCBB00;color:#1A0B3D;font:inherit;font-weight:700;padding:10px 18px;border-radius:12px;cursor:pointer}
@media print{body{background:#fff;padding:0}.inv{box-shadow:none;border-radius:0}.pr{display:none}}</style></head><body>
<div class="pr"><button onclick="print()">طباعة أو حفظ PDF</button></div>
<div class="inv"><div class="hd"><div><h1>${esc(o.site)}</h1><div class="mu">${address ? esc(address) + '<br>' : ''}${phone ? `<span dir="ltr">${esc(phone)}</span><br>` : ''}${taxId ? 'الرقم الضريبي: <span dir="ltr">' + esc(taxId) + '</span>' : ''}</div></div>
<div class="mu" style="text-align:end"><b style="font-size:20px;color:#1A0B3D">فاتورة</b><br>رقم: <span dir="ltr">#${esc(ref.slice(2, 10).toUpperCase())}</span><br>التاريخ: <span dir="ltr">${date}</span><br>${o.status === 'paid' ? 'مدفوعة' + (o.method === 'stripe' ? ' (Stripe)' : o.method === 'paypal' ? ' (PayPal)' : ' (Paymob)') : 'الدفع عند الاستلام'}</div></div>
<div class="pt"><div><b>إلى</b><span class="mu">${esc(o.name || '')}${o.address ? '<br>' + esc(o.address) : ''}</span></div></div>
<table><thead><tr><th>#</th><th>البيان</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>${rows}</tbody>
<tfoot>${line('المجموع', o.subtotal ?? o.total)}${Number(o.discount) > 0 ? line('خصم' + (o.coupon ? ' (' + esc(o.coupon) + ')' : ''), o.discount, true) : ''}${Number(o.shipping) > 0 ? line('التوصيل' + (o.zone ? ' · ' + esc(o.zone) : ''), o.shipping) : ''}${Number(o.tax) > 0 ? line(`الضريبة${o.tax_rate ? ' ' + Number(o.tax_rate) + '%' : ''}${o.tax_included ? ' (مشمولة في الأسعار)' : ''}`, o.tax) : ''}
<tr><td colspan="4">الإجمالي (${cur})</td><td dir="ltr">${fmt(o.total)}</td></tr></tfoot></table>
<div class="ft">شكراً لتعاملكم معنا · مدعوم من نجم</div></div></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
