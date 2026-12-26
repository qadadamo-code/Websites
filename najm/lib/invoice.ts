// A printable invoice for one store order, built in the owner's browser from the order row.
// Every value is escaped: names, addresses and notes are typed by visitors.

export type InvoiceOrder = {
  ref: string; status: string; total: number; currency?: string; method?: string | null; created_at: string;
  items: { name: string; qty: number; price: number; variant?: string }[];
  customer: { name?: string; phone?: string; address?: string; notes?: string };
  zone?: string | null; coupon?: string | null; discount?: number; shipping?: number; tracking?: string | null; carrier?: string | null;
};
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const money = (n: unknown) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function invoiceNumber(ref: string) { return String(ref || '').slice(2, 10).toUpperCase(); }

export function invoiceHtml(o: InvoiceOrder, opt: { store: string; ar: boolean }): string {
  const T = (a: string, b: string) => (opt.ar ? a : b);
  const cur = /^[A-Z]{3}$/.test(o.currency || '') ? (o.currency as string) : 'EGP';
  const sub = o.items.reduce((a, i) => a + (Number(i.price) || 0) * (Number(i.qty) || 0), 0);
  const day = new Date(o.created_at); const date = isNaN(day.getTime()) ? '' : day.toISOString().slice(0, 10);
  const paid = o.status === 'cod' ? T('الدفع عند الاستلام', 'Cash on delivery') : T('مدفوع', 'Paid') + (o.method === 'pos' ? ' · ' + T('بيع في المحل', 'In-store sale') : o.method && o.method !== 'cod' ? ' · ' + esc(o.method) : '');
  const row = (l: string, v: string, b = false) => `<tr${b ? ' class="t"' : ''}><td>${l}</td><td dir="ltr">${v}</td></tr>`;
  return `<!doctype html><html lang="${opt.ar ? 'ar' : 'en'}" dir="${opt.ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(T('فاتورة', 'Invoice'))} ${esc(invoiceNumber(o.ref))}</title>
<style>*{box-sizing:border-box}body{margin:0;padding:32px;font:14px/1.7 "IBM Plex Sans Arabic","Inter Tight",system-ui,sans-serif;color:#1a1a1a;background:#fff}h1{font-size:22px;margin:0}header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid #1a1a1a;padding-bottom:14px;margin-bottom:18px}.m{color:#666;font-size:13px}table{width:100%;border-collapse:collapse}th,td{padding:8px 6px;text-align:start;border-bottom:1px solid #e5e5e5}th{font-size:12px;color:#666}td.n,th.n{text-align:end;white-space:nowrap}.s{width:min(320px,100%);margin-inline-start:auto;margin-top:14px}.s td{border:0;padding:4px 6px}.s td:last-child{text-align:end}.s .t td{font-weight:800;font-size:16px;border-top:2px solid #1a1a1a;padding-top:8px}.c{margin:0 0 18px}@media print{body{padding:0}}</style></head><body>
<header><div><h1>${esc(opt.store)}</h1><div class="m">${esc(T('فاتورة رقم', 'Invoice no.'))} <span dir="ltr">${esc(invoiceNumber(o.ref))}</span></div></div><div class="m" style="text-align:end"><div dir="ltr">${esc(date)}</div><div>${paid}</div></div></header>
<div class="c"><b>${esc(o.customer?.name || '')}</b><div dir="ltr" style="text-align:start">${esc(o.customer?.phone || '')}</div><div>${esc(o.customer?.address || '')}${o.zone ? ' · ' + esc(o.zone) : ''}</div>${o.customer?.notes ? `<div class="m">${esc(o.customer.notes)}</div>` : ''}${o.tracking ? `<div class="m">${esc(T('رقم الشحنة', 'Tracking'))}: <span dir="ltr">${esc(o.tracking)}</span>${o.carrier ? ' · ' + esc(o.carrier) : ''}</div>` : ''}</div>
<table><thead><tr><th>${esc(T('المنتج', 'Item'))}</th><th class="n">${esc(T('الكمية', 'Qty'))}</th><th class="n">${esc(T('السعر', 'Price'))}</th><th class="n">${esc(T('المجموع', 'Total'))}</th></tr></thead><tbody>
${o.items.map((i) => `<tr><td>${esc(i.name)}${i.variant ? ` <span class="m">(${esc(i.variant)})</span>` : ''}</td><td class="n">${esc(Number(i.qty) || 0)}</td><td class="n" dir="ltr">${money(i.price)}</td><td class="n" dir="ltr">${money((Number(i.price) || 0) * (Number(i.qty) || 0))}</td></tr>`).join('\n')}
</tbody></table>
<table class="s">${row(esc(T('المجموع الفرعي', 'Subtotal')), money(sub))}${Number(o.discount) > 0 ? row(esc(T('الخصم', 'Discount')) + (o.coupon ? ' (' + esc(o.coupon) + ')' : ''), '-' + money(o.discount)) : ''}${Number(o.shipping) > 0 ? row(esc(T('التوصيل', 'Delivery')), money(o.shipping)) : ''}${row(esc(T('الإجمالي', 'Total')), money(o.total) + ' ' + cur, true)}</table>
</body></html>`;
}
