'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Printer, Trash2, Search } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { addLine, setLine, posTotals, posKey, type PosLine } from '@/lib/pos';
import { invoiceHtml } from '@/lib/invoice';

// Point of sale (schema v110): the owner sells to a customer in the shop. The pieces come out of the branch picked
// here, and the sale is saved as a paid, delivered order, so it shows in orders, sales, profit and the invoice.

type Product = { key: string; name: string; price: number; image: string | null; options: { label: string; price?: number | null }[] };
type Stock = { key: string; qty: number; track: boolean; branch_qty?: Record<string, number> };
const fmt = (n: number) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

export function PosBox({ projectId, branches, currency, onSold }: { projectId: string; branches: string[]; currency: string; onSold: () => void }) {
  const { t, lang } = useUI();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [stock, setStock] = useState<Record<string, Stock>>({});
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<PosLine[]>([]);
  const [branch, setBranch] = useState(branches[0] || '');
  const [pay, setPay] = useState<'cash' | 'card'>('cash');
  const [disc, setDisc] = useState('');
  const [who, setWho] = useState({ name: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [last, setLast] = useState<{ ref: string; total: number; lines: PosLine[]; disc: number; name: string; phone: string; pay: string } | null>(null);

  const load = useCallback(async () => {
    const c = sb();
    const [p, s] = await Promise.all([
      c.from('najm_products').select('key,name,price,image,options').eq('project_id', projectId).eq('active', true).order('sort').limit(500),
      c.from('najm_stock').select('key,qty,track,branch_qty').eq('project_id', projectId),
    ]);
    setProducts((p.data || []) as Product[]);
    setStock(Object.fromEntries(((s.data || []) as Stock[]).map((x) => [x.key, x])));
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (branch && !branches.includes(branch)) setBranch(branches[0] || ''); }, [branches, branch]);

  /** Pieces left of a product (and option) where this sale takes them from: the picked branch, or the total. */
  const left = (key: string): number | null => {
    const s = stock[key];
    if (!s || !s.track) return null;
    return branch && s.branch_qty && Object.keys(s.branch_qty).length && s.branch_qty[branch] != null ? Number(s.branch_qty[branch]) : s.qty;
  };
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    return (products || []).filter((p) => !k || p.name.toLowerCase().includes(k)).slice(0, 60);
  }, [products, q]);
  const tot = posTotals(cart, disc);

  async function sell() {
    if (!cart.length || busy) return;
    setBusy(true); setMsg(''); setErr('');
    const { data, error } = await sb().rpc('najm_pos_sale', { p_project: projectId, p_items: cart, p_branch: branch || null, p_pay: pay, p_discount: tot.disc, p_customer: who });
    setBusy(false);
    const r = data as { ok?: boolean; ref?: string; total?: number; error?: string; bad?: string[] } | null;
    if (error || !r) { setErr(/najm_pos_sale|function/i.test(error?.message || '') ? t('نقطة البيع غير مفعّلة بعد على هذا الخادم.', 'The point of sale is not switched on yet.') : t('لم يُسجَّل البيع. حاول مرة أخرى.', 'The sale was not saved. Try again.')); return; }
    if (r.error === 'stock') { setErr(t('لا يكفي المخزون', 'Not enough stock') + (branch ? t(` في فرع ${branch}`, ` in ${branch}`) : '') + ': ' + (r.bad || []).map((k) => cart.find((l) => l.key === k)?.name || k).join('، ')); return; }
    if (r.error || !r.ref) { setErr(t('راجع الأسعار والكميات.', 'Check the prices and quantities.')); return; }
    setLast({ ref: r.ref, total: Number(r.total || tot.total), lines: cart, disc: tot.disc, name: who.name, phone: who.phone, pay });
    setMsg(t(`تم البيع: ${fmt(Number(r.total || tot.total))} ${currency}.`, `Sale saved: ${fmt(Number(r.total || tot.total))} ${currency}.`));
    setCart([]); setDisc(''); setWho({ name: '', phone: '' });
    load(); onSold();
  }
  async function receipt() {
    if (!last) return;
    const { data } = await sb().from('najm_projects').select('name').eq('id', projectId).maybeSingle();
    const html = invoiceHtml({ ref: last.ref, status: 'paid', method: 'pos', total: last.total, currency, created_at: new Date().toISOString(), discount: last.disc,
      items: last.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price, ...(l.variant ? { variant: l.variant } : {}) })), customer: { name: last.name, phone: last.phone } }, { store: String(data?.name || ''), ar: lang === 'ar' });
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin allow-modals'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;inset-inline-end:0;bottom:0';
    f.srcdoc = html;
    f.onload = () => { try { f.contentWindow?.focus(); f.contentWindow?.print(); } catch { /* the browser refused to print */ } setTimeout(() => f.remove(), 60000); };
    document.body.appendChild(f);
  }

  return (
    <div className="pos">
      <div className="pos-pick">
        <div className="db-tools"><Search size={14} /><input className="input st-in" dir="auto" placeholder={t('ابحث عن منتج', 'Find a product')} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {products && products.length === 0 && <p className="muted sm">{t('أضف منتجاتك أولاً في تبويب «المنتجات».', 'Add your products in the Products tab first.')}</p>}
        <div className="pos-grid">
          {shown.map((p) => (p.options?.length ? p.options : [null]).map((o) => {
            const price = o?.price != null ? Number(o.price) : Number(p.price);
            const n = left(posKey({ name: p.name, ...(o ? { variant: o.label } : {}) }));
            return (
              <button key={p.key + (o?.label || '')} className="pos-item" disabled={n != null && n <= 0} onClick={() => setCart((c) => addLine(c, { name: p.name, ...(o ? { variant: o.label } : {}), price }))}>
                <b>{p.name}</b>{o && <span className="muted sm">{o.label}</span>}
                <span dir="ltr">{fmt(price)}</span>{n != null && <span className="muted sm">{t(`متاح ${n}`, `${n} left`)}</span>}
              </button>
            );
          }))}
        </div>
      </div>
      <div className="pos-cart">
        <b>{t('الفاتورة', 'Sale')}</b>
        {cart.length === 0 ? <p className="muted sm">{t('اضغط على منتج لإضافته.', 'Tap a product to add it.')}</p> : cart.map((l) => (
          <div key={l.key} className="pos-line">
            <span>{l.name}{l.variant ? ` (${l.variant})` : ''}</span>
            <span className="pos-qty">
              <button className="btn btn-ghost sm" aria-label={t('أنقص', 'Less')} onClick={() => setCart((c) => setLine(c, l.key, { qty: l.qty - 1 }))}><Minus size={12} /></button>
              <b>{l.qty}</b>
              <button className="btn btn-ghost sm" aria-label={t('زد', 'More')} onClick={() => setCart((c) => setLine(c, l.key, { qty: l.qty + 1 }))}><Plus size={12} /></button>
            </span>
            <input className="input st-qty" type="number" min={0} step="0.01" aria-label={t('السعر', 'Price')} value={l.price} onChange={(e) => setCart((c) => setLine(c, l.key, { price: Number(e.target.value) }))} />
            <button className="btn btn-ghost sm" aria-label={t('احذف', 'Remove')} onClick={() => setCart((c) => setLine(c, l.key, { qty: 0 }))}><Trash2 size={12} /></button>
          </div>
        ))}
        {branches.length > 0 && <label className="pos-f">{t('الفرع', 'Branch')}<select className="input" value={branch} onChange={(e) => setBranch(e.target.value)}>{branches.map((b) => <option key={b} value={b}>{b}</option>)}</select></label>}
        <div className="pos-f">{t('الدفع', 'Payment')}
          <label className="st-ck"><input type="radio" checked={pay === 'cash'} onChange={() => setPay('cash')} />{t('نقداً', 'Cash')}</label>
          <label className="st-ck"><input type="radio" checked={pay === 'card'} onChange={() => setPay('card')} />{t('بطاقة (جهاز المحل)', 'Card (shop terminal)')}</label>
        </div>
        <label className="pos-f">{t('خصم بالمبلغ', 'Discount amount')}<input className="input st-qty" type="number" min={0} step="0.01" value={disc} onChange={(e) => setDisc(e.target.value)} /></label>
        <div className="db-tools">
          <input className="input st-in" dir="auto" placeholder={t('اسم الزبون (اختياري)', 'Customer name (optional)')} value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} />
          <input className="input st-in" dir="ltr" placeholder={t('هاتفه (اختياري)', 'Phone (optional)')} value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value })} />
        </div>
        <div className="st-li"><span>{t('المجموع', 'Subtotal')}</span><span dir="ltr">{fmt(tot.sub)}</span></div>
        {tot.disc > 0 && <div className="st-li"><span>{t('الخصم', 'Discount')}</span><span dir="ltr">-{fmt(tot.disc)}</span></div>}
        <div className="st-li"><span><b>{t('الإجمالي', 'Total')}</b></span><span dir="ltr"><b>{fmt(tot.total)} {currency}</b></span></div>
        <button className="btn btn-primary" disabled={!cart.length || busy} onClick={sell}>{busy ? t('جارٍ التسجيل…', 'Saving…') : t('أتمم البيع', 'Complete sale')}</button>
        {msg && <div className="ok">{msg} {last && <button className="btn btn-ghost sm" onClick={receipt}><Printer size={12} />{t('اطبع الإيصال', 'Print receipt')}</button>}</div>}
        {err && <div className="err">{err}</div>}
        <p className="muted sm">{t('البيع في المحل يُخصم من الفرع المختار ويُسجَّل طلباً مدفوعاً ومسلَّماً، فيظهر في الطلبات والمبيعات والأرباح. ولا يصل للزبون أي رسالة.', 'A shop sale comes out of the chosen branch and is saved as a paid, delivered order, so it shows in orders, sales and profit. Nothing is sent to the customer.')}</p>
      </div>
    </div>
  );
}
