'use client';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ShoppingBag, Printer, Plus, Trash2, Save, Truck, Ticket, Boxes, BarChart3, Settings2, Download, Undo2, FileDown, Star, Wallet, Store as StoreIcon } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { toXlsx, downloadBlob } from '@/lib/xlsx';
import { ProductsBox } from './ProductsBox';
import { ReviewsBox } from './ReviewsBox';
import { ExpensesBox } from './ExpensesBox';
import { PosBox } from './PosBox';
import { expensesSince } from '@/lib/expenses';
import type { Profit } from '@/lib/profit';
import { invoiceHtml } from '@/lib/invoice';
import { csvCell } from '@/lib/csv';
import { returnOwed } from '@/lib/store';
import './hub.css';

// The store behind a site's checkout: orders with their delivery status and tracking number, coupons,
// stock per product (filled from the page in one step), cash on delivery, delivery areas, tax and a sales report.

type Zone = { name: string; fee: number | string; free_over?: number | string | null };
type Carrier = { name: string; url: string };
type Store = { cod: boolean; tax_rate: number; tax_included: boolean; min_order: number; zones: Zone[]; low_stock: number; currency: string; carriers: Carrier[]; returns_days: number; cart_reminder: boolean; branches?: string[] };
type Ret = { id: number; ref: string; items: { name: string; qty: number; price: number }[]; reason: string; status: string; amount: number | null; restocked: boolean; note: string | null; created_at: string };
type Digital = { key: string; name: string; url: string; note: string | null };
const CURS = ['EGP', 'USD', 'EUR', 'GBP', 'SAR', 'AED', 'QAR', 'MAD', 'TRY', 'CAD', 'AUD'];
type Coupon = { id?: number; code: string; kind: 'percent' | 'fixed' | 'shipping'; value: number; min_total: number; max_uses: number | null; used?: number; once_per_phone: boolean; ends_at: string | null; enabled: boolean };
type Stock = { key: string; name: string; qty: number; track: boolean; sku?: string | null; branch_qty?: Record<string, number> };
/** Branch names as typed: trimmed, no repeats, at most 10 (schema v108). */
const cleanBranches = (l: unknown): string[] => Array.from(new Set((Array.isArray(l) ? l : String(l ?? '').split(/[,،\n]/)).map((x) => String(x).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean))).slice(0, 10);
type Order = { ref: string; status: string; total: number; currency?: string; method?: string | null; items: { name: string; qty: number; price: number; variant?: string }[]; customer: { name?: string; phone?: string; address?: string; notes?: string }; created_at: string; fulfillment: string; tracking: string | null; carrier: string | null; zone: string | null; coupon: string | null; discount: number; shipping: number };
type Report = { orders: number; revenue: number; discounts: number; shipping: number; tax: number; cod: number; card: number; open: number; by_day: { day: string; orders: number; revenue: number }[]; top: { name: string; qty: number; revenue: number }[]; coupons: { code: string; uses: number; discount: number }[]; low: { name: string; qty: number }[] };

const FUL: [string, string, string][] = [['new', 'جديد', 'New'], ['preparing', 'قيد التجهيز', 'Preparing'], ['shipped', 'خرج للتوصيل', 'Shipped'], ['delivered', 'تم التسليم', 'Delivered'], ['cancelled', 'ملغي', 'Cancelled']];
const blankStore: Store = { cod: false, tax_rate: 0, tax_included: true, min_order: 0, zones: [], low_stock: 3, currency: 'EGP', carriers: [], returns_days: 14, cart_reminder: false };
const norm = (t: string) => t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/ـ/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const fmt = (n: number) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

type View = 'pos' | 'orders' | 'returns' | 'report' | 'expenses' | 'coupons' | 'products' | 'reviews' | 'stock' | 'digital' | 'settings';
/** `only`: the tabs a member with the products-and-stock or the accountant role may open (schema v107); the owner and editors get all. */
export function StoreBox({ projectId, only }: { projectId: string; only?: View[] }) {
  const { t, lang, day } = useUI();
  const [view, setView] = useState<View>(only?.[0] || 'orders');
  const [expTotal, setExpTotal] = useState<number | null>(null);
  const [rets, setRets] = useState<Ret[]>([]);
  const [digi, setDigi] = useState<Digital[]>([]);
  const [newD, setNewD] = useState({ name: '', url: '', note: '' });
  const [hasMore, setHasMore] = useState(true);
  const [ready, setReady] = useState<boolean | null>(null);
  const [store, setStore] = useState<Store>(blankStore);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [stock, setStock] = useState<Stock[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [rep, setRep] = useState<Report | null>(null);
  const [prof, setProf] = useState<Profit | null>(null);
  const [days, setDays] = useState(30);
  const [wish, setWish] = useState<{ item: string; adds: number; removes: number }[] | null>(null);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [newC, setNewC] = useState<Coupon | null>(null);
  const [newS, setNewS] = useState({ name: '', qty: '' });
  const [delAsk, setDelAsk] = useState<string | null>(null);
  const say = (m: string, e = '') => { setMsg(m); setErr(e); };
  const branchList = cleanBranches(store.branches);

  const load = useCallback(async () => {
    const c = sb();
    const [st, cp, sk, od, rt, dg] = await Promise.all([
      c.from('najm_store').select('*').eq('project_id', projectId).maybeSingle(),
      c.from('najm_site_coupons').select('id,code,kind,value,min_total,max_uses,used,once_per_phone,ends_at,enabled').eq('project_id', projectId).order('id'),
      c.from('najm_stock').select('key,name,qty,track,sku,branch_qty').eq('project_id', projectId).order('name'),
      c.from('najm_pay_orders').select('ref,status,total,currency,method,items,customer,created_at,fulfillment,tracking,carrier,zone,coupon,discount,shipping').eq('project_id', projectId).in('status', ['paid', 'cod']).order('id', { ascending: false }).limit(100),
      c.from('najm_returns').select('id,ref,items,reason,status,amount,restocked,note,created_at').eq('project_id', projectId).order('id', { ascending: false }).limit(100),
      c.from('najm_digital').select('key,name,url,note').eq('project_id', projectId).order('name'),
    ]);
    setHasMore(!rt.error); // before schema v44 there are no returns or digital products
    setRets((rt.data as Ret[]) || []); setDigi((dg.data as Digital[]) || []);
    if (st.error && /najm_store/.test(st.error.message)) { setReady(false); return; }
    setReady(true);
    if (st.data) setStore({ ...blankStore, ...(st.data as Store) });
    setCoupons((cp.data as Coupon[]) || []); setStock((sk.data as Stock[]) || []); setOrders((od.data as Order[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (view !== 'report') return;
    sb().rpc('najm_store_report', { p_project: projectId, p_days: days }).then(({ data }) => setRep(data as Report));
    setProf(null);
    fetch('/api/store', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectId, action: 'profit', days }) })
      .then((r) => (r.ok ? r.json() : null)).then((j) => setProf(j?.profit || null)).catch(() => setProf(null));
    // the store's recorded expenses in the same period, for profit after expenses (schema v107)
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    setExpTotal(null);
    sb().from('najm_store_expenses').select('spent_on,amount').eq('project_id', projectId).gte('spent_on', since).limit(5000).then(({ data, error }) => setExpTotal(error ? null : expensesSince((data as { spent_on: string; amount: number }[]) || [], since)));
    sb().from('najm_wishes').select('item,adds,removes').eq('project_id', projectId).order('adds', { ascending: false }).limit(10).then(({ data, error }) => setWish(error ? null : ((data as { item: string; adds: number; removes: number }[]) || [])));
  }, [view, days, projectId]);

  async function saveStore() {
    const zones = store.zones.map((z) => ({ name: String(z.name).trim(), fee: Number(z.fee) || 0, free_over: z.free_over === '' || z.free_over == null ? null : Number(z.free_over) })).filter((z) => z.name);
    const carriers = (store.carriers || []).map((c) => ({ name: String(c.name).trim().slice(0, 40), url: String(c.url).trim().slice(0, 300) })).filter((c) => c.name && /^https:\/\/[^\s<>"]+\{n\}/.test(c.url));
    const more = hasMore ? { currency: store.currency, carriers, returns_days: Math.max(0, Math.min(90, Math.floor(Number(store.returns_days) || 0))), cart_reminder: store.cart_reminder, branches: cleanBranches(store.branches) } : {};
    const { error } = await sb().from('najm_store').upsert({ project_id: projectId, cod: store.cod, tax_rate: Number(store.tax_rate) || 0, tax_included: store.tax_included, min_order: Number(store.min_order) || 0, zones, low_stock: Number(store.low_stock) || 0, ...more, updated_at: new Date().toISOString() });
    if (error) say('', t('لم يُحفظ: راجع الأرقام (الضريبة حتى 30%).', 'Not saved: check the numbers (tax up to 30%).')); else say(t('حُفظت إعدادات المتجر.', 'Store settings saved.'));
  }
  async function saveCoupon() {
    if (!newC) return;
    const code = newC.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,30}$/.test(code)) return say('', t('الكود من حروف إنجليزية وأرقام فقط، 2 إلى 30 حرفاً.', 'Code: Latin letters and digits, 2 to 30.'));
    const row = { project_id: projectId, code, kind: newC.kind, value: Number(newC.value) || 0, min_total: Number(newC.min_total) || 0, max_uses: newC.max_uses ? Number(newC.max_uses) : null, once_per_phone: newC.once_per_phone, ends_at: newC.ends_at || null, enabled: newC.enabled };
    const { error } = newC.id ? await sb().from('najm_site_coupons').update(row).eq('id', newC.id) : await sb().from('najm_site_coupons').insert(row);
    if (error) return say('', /duplicate|unique/i.test(error.message) ? t('هذا الكود موجود.', 'That code exists.') : t('لم يُحفظ الكود.', 'Not saved.'));
    setNewC(null); say(t('حُفظ الكود.', 'Code saved.')); load();
  }
  async function delCoupon(id: number) {
    if (delAsk !== 'c' + id) { setDelAsk('c' + id); return; }
    setDelAsk(null); await sb().from('najm_site_coupons').delete().eq('id', id); load();
  }
  // one branch's quantity; the total is their sum, kept by the database (schema v108)
  async function setBranchQty(s: Stock, branch: string, qty: number) {
    const next = { ...(s.branch_qty || {}) };
    if (!Object.keys(next).length && s.qty > 0 && branch !== branchList[0]) next[branchList[0]] = s.qty; // stock before branches stays in the first one
    next[branch] = Math.max(0, Math.floor(qty) || 0);
    const { data, error } = await sb().from('najm_stock').update({ branch_qty: next, updated_at: new Date().toISOString() }).eq('project_id', projectId).eq('key', s.key).select('qty,branch_qty').maybeSingle();
    if (error || !data) { say('', t('لم يُحفظ.', 'Not saved.')); return; }
    setStock((l) => l.map((x) => (x.key === s.key ? { ...x, qty: data.qty, branch_qty: data.branch_qty } : x)));
  }
  async function setQty(s: Stock, qty: number, track = s.track) {
    await sb().from('najm_stock').update({ qty: Math.max(0, Math.floor(qty)), track, updated_at: new Date().toISOString() }).eq('project_id', projectId).eq('key', s.key);
    setStock((l) => l.map((x) => (x.key === s.key ? { ...x, qty: Math.max(0, Math.floor(qty)), track } : x)));
  }
  async function addStock() {
    const name = newS.name.trim(); if (!name) return;
    const { error } = await sb().from('najm_stock').upsert({ project_id: projectId, key: norm(name), name, qty: Math.max(0, Number(newS.qty) || 0), track: true });
    if (error) return say('', t('لم يُحفظ.', 'Not saved.'));
    setNewS({ name: '', qty: '' }); load();
  }
  async function fromPage() {
    const r = await fetch('/api/store?project=' + projectId, { cache: 'no-store' }); const j = await r.json().catch(() => ({}));
    const have = new Set(stock.map((s) => s.key));
    const rows = ((j.products || []) as { key: string; name: string }[]).filter((p) => !have.has(p.key)).map((p) => ({ project_id: projectId, key: p.key, name: p.name, qty: 0, track: false }));
    if (!rows.length) return say(t('لا منتجات جديدة في الصفحة.', 'No new products on the page.'));
    const { error } = await sb().from('najm_stock').insert(rows);
    if (error) return say('', t('تعذّر الجلب.', 'Could not import.'));
    say(t(`أُضيف ${rows.length} منتج. فعّل التتبّع واكتب الكمية لكل منتج تريد عدّه.`, `${rows.length} products added. Turn tracking on and set quantities.`)); load();
  }
  // A printable invoice, built here from the order row and shown in a frame that cannot run scripts.
  async function printInvoice(o: Order) {
    const { data } = await sb().from('najm_projects').select('name').eq('id', projectId).maybeSingle();
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin allow-modals'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;inset-inline-end:0;bottom:0';
    f.srcdoc = invoiceHtml(o, { store: String(data?.name || ''), ar: lang === 'ar' });
    f.onload = () => { try { f.contentWindow?.focus(); f.contentWindow?.print(); } catch { /* the browser refused to print */ } setTimeout(() => f.remove(), 60000); };
    document.body.appendChild(f);
  }
  async function delStock(key: string) {
    if (delAsk !== 's' + key) { setDelAsk('s' + key); return; }
    setDelAsk(null); await sb().from('najm_stock').delete().eq('project_id', projectId).eq('key', key); load();
  }
  async function fulfill(o: Order, status: string, tracking = o.tracking || '', carrier = o.carrier || '') {
    const { data, error } = await sb().rpc('najm_order_fulfill', { p_ref: o.ref, p_status: status, p_tracking: tracking, p_carrier: carrier });
    if (error) return say('', t('لم يتغيّر الطلب.', 'Order not updated.'));
    // reopening a cancelled order takes its stock again; it is refused when the pieces are gone (schema v109)
    if ((data as { error?: string } | null)?.error === 'stock') return say('', t('لا يكفي المخزون لإعادة فتح هذا الطلب. زِد الكمية في تبويب «المخزون» ثم حاول مرة أخرى.', 'Not enough stock to reopen this order. Add stock in the Stock tab and try again.'));
    setOrders((l) => l.map((x) => (x.ref === o.ref ? { ...x, fulfillment: status, tracking: tracking || null, carrier: carrier || null } : x)));
    if (status === 'cancelled' || o.fulfillment === 'cancelled') load();
  }
  async function decideReturn(r: Ret, status: 'approved' | 'rejected' | 'refunded', amount: string, restock: boolean, note: string) {
    const { data, error } = await sb().rpc('najm_return_decide', { p_id: r.id, p_status: status, p_amount: amount === '' ? null : Number(amount), p_restock: restock, p_note: note });
    if (error || (data as { error?: string } | null)?.error) return say('', (data as { error?: string } | null)?.error === 'amount' ? t('المبلغ أكبر من قيمة الطلب.', 'The amount is more than the order.') : t('لم يُحفظ القرار.', 'Not saved.'));
    say(t('حُفظ القرار، ويراه العميل في صفحة طلبه.', 'Saved. The customer sees it on their order page.')); load();
  }
  async function addDigital() {
    const name = newD.name.trim(), url = newD.url.trim();
    if (!name || !/^https:\/\/\S{4,}$/.test(url)) return say('', t('اكتب اسم المنتج كما في الصفحة ورابطاً يبدأ بـ https://', 'Enter the product name as on the page and an https:// link.'));
    const { error } = await sb().from('najm_digital').upsert({ project_id: projectId, key: norm(name), name, url, note: newD.note.trim() || null, updated_at: new Date().toISOString() });
    if (error) return say('', t('لم يُحفظ.', 'Not saved.'));
    setNewD({ name: '', url: '', note: '' }); say(t('حُفظ. يظهر الرابط للعميل في صفحة طلبه بعد الدفع فقط.', 'Saved. The customer sees the link on their order page once paid.')); load();
  }
  async function delDigital(key: string) {
    if (delAsk !== 'd' + key) { setDelAsk('d' + key); return; }
    setDelAsk(null); await sb().from('najm_digital').delete().eq('project_id', projectId).eq('key', key); load();
  }
  function exportOrders(kind: 'csv' | 'xlsx' = 'csv') {
    const head = ['ref', 'date', 'status', 'fulfillment', 'name', 'phone', 'address', 'zone', 'coupon', 'discount', 'shipping', 'total', 'items', 'tracking'];
    if (kind === 'xlsx') return downloadBlob(toXlsx([head, ...orders.map((o) => [o.ref, o.created_at, o.status, o.fulfillment, o.customer?.name, o.customer?.phone, o.customer?.address, o.zone, o.coupon, o.discount, o.shipping, o.total, o.items.map((i) => `${i.qty}x ${i.name}${i.variant ? ' (' + i.variant + ')' : ''}`).join('; '), o.tracking])], { sheet: 'orders', rtl: lang === 'ar' }), 'orders.xlsx');
    const esc = csvCell;
    const lines = orders.map((o) => [o.ref, o.created_at, o.status, o.fulfillment, o.customer?.name, o.customer?.phone, o.customer?.address, o.zone, o.coupon, o.discount, o.shipping, o.total, o.items.map((i) => `${i.qty}x ${i.name}${i.variant ? ' (' + i.variant + ')' : ''}`).join('; '), o.tracking].map(esc).join(','));
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'orders.csv'; a.click();
  }

  if (ready === false) return <div className="card db"><h3><ShoppingBag size={18} /> {t('المتجر', 'Store')}</h3><p className="muted">{t('المتجر غير مفعّل بعد على هذا الخادم.', 'The store is not switched on yet.')}</p></div>;
  const ALL: [View, string, string, ReactNode][] = [['orders', 'الطلبات', 'Orders', <Truck key="o" size={14} />], ['pos', 'البيع في المحل', 'Shop sale', <StoreIcon key="pos" size={14} />], ['report', 'المبيعات', 'Sales', <BarChart3 key="r" size={14} />], ['expenses', 'المصروفات', 'Expenses', <Wallet key="e" size={14} />], ['coupons', 'الكوبونات', 'Coupons', <Ticket key="c" size={14} />], ['returns', 'المرتجعات', 'Returns', <Undo2 key="rt" size={14} />], ['products', 'المنتجات', 'Products', <ShoppingBag key="p" size={14} />], ['reviews', 'التقييمات', 'Reviews', <Star key="rv" size={14} />], ['stock', 'المخزون', 'Stock', <Boxes key="s" size={14} />], ['digital', 'منتجات رقمية', 'Digital', <FileDown key="dg" size={14} />], ['settings', 'الإعدادات', 'Settings', <Settings2 key="g" size={14} />]];
  const V = only ? ALL.filter(([k]) => only.includes(k)) : ALL;
  return (
    <div className="card db st">
      <div className="db-top">
        <h3><ShoppingBag size={18} /> {t('المتجر', 'Store')}</h3>
        <div className="db-views">{V.map(([k, a, b, ic]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => { setView(k); say(''); }}>{ic}{t(a, b)}</button>)}</div>
      </div>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}

      {view === 'pos' && <PosBox projectId={projectId} branches={branchList} currency={store.currency || 'EGP'} onSold={load} />}

      {view === 'orders' && (
        <div className="db-main">
          <div className="db-tools"><span className="muted">{t('الطلبات المدفوعة والدفع عند الاستلام. غيّر حالة كل طلب ليراها العميل في صفحة طلبه.', 'Paid and cash-on-delivery orders. The customer sees each status on their order page.')}</span>
            <button className="btn btn-ghost sm" onClick={() => exportOrders('xlsx')} disabled={!orders.length}><Download size={14} />Excel</button><button className="btn btn-ghost sm" onClick={() => exportOrders('csv')} disabled={!orders.length}><Download size={14} />CSV</button></div>
          {orders.length === 0 ? <p className="muted db-empty">{t('لا طلبات بعد.', 'No orders yet.')}</p> : orders.map((o) => (
            <div key={o.ref} className={'st-o ' + o.fulfillment}>
              <div className="st-oh"><b>#{o.ref.slice(2, 10).toUpperCase()}</b><span>{o.customer?.name} · <span dir="ltr">{o.customer?.phone}</span></span><b dir="ltr">{fmt(o.total)} {o.currency || 'EGP'}</b><em>{o.status === 'cod' ? t('عند الاستلام', 'COD') : o.method === 'stripe' ? t('مدفوع · Stripe', 'Paid · Stripe') : o.method === 'paypal' ? t('مدفوع · PayPal', 'Paid · PayPal') : t('مدفوع', 'Paid')}</em></div>
              <div className="muted sm">{o.items.map((i) => `${i.qty} × ${i.name}${i.variant ? ' (' + i.variant + ')' : ''}`).join('، ')}{o.zone ? ` · ${o.zone}` : ''}{o.coupon ? ` · ${o.coupon}` : ''}{o.customer?.address ? ` · ${o.customer.address}` : ''} · {new Date(o.created_at).toLocaleString()}</div>
              <div className="fl-row">
                <select value={o.fulfillment} onChange={(e) => fulfill(o, e.target.value)}>{FUL.map(([k, a, b]) => <option key={k} value={k}>{t(a, b)}</option>)}</select>
                <input className="input" placeholder={t('رقم الشحنة', 'Tracking number')} defaultValue={o.tracking || ''} onBlur={(e) => e.target.value !== (o.tracking || '') && fulfill(o, o.fulfillment === 'new' || o.fulfillment === 'preparing' ? 'shipped' : o.fulfillment, e.target.value)} />
                <input className="input" list={'carriers-' + projectId} placeholder={t('شركة الشحن', 'Carrier')} defaultValue={o.carrier || ''} onBlur={(e) => e.target.value !== (o.carrier || '') && fulfill(o, o.fulfillment, o.tracking || '', e.target.value)} />
                <button className="btn btn-ghost sm" onClick={() => printInvoice(o)}><Printer size={14} />{t('فاتورة', 'Invoice')}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <datalist id={'carriers-' + projectId}>{(store.carriers || []).map((c) => <option key={c.name} value={c.name} />)}</datalist>

      {view === 'returns' && (
        <div className="db-main">
          <p className="muted sm">{t('يطلب العميل الإرجاع من صفحة طلبه بعد التسليم، خلال المدة التي تحددها في الإعدادات، وبرقم الهاتف المسجّل في الطلب. نفّذ الاسترداد من لوحة Paymob أو Stripe، ثم سجّله هنا ليراه العميل.', 'Customers ask from their order page after delivery, within the window you set, with the phone on the order. Make the refund in Paymob or Stripe, then record it here so the customer sees it.')}</p>
          {!hasMore ? <p className="muted db-empty">{t('المرتجعات غير مفعّلة بعد على هذا الخادم.', 'Returns are not switched on yet.')}</p> : rets.length === 0 ? <p className="muted db-empty">{t('لا طلبات إرجاع.', 'No return requests.')}</p> : rets.map((r) => <ReturnRow key={r.id} r={r} order={orders.find((o) => o.ref === r.ref)} t={t} onDecide={decideReturn} />)}
        </div>
      )}

      {view === 'digital' && (
        <div className="db-main">
          <p className="muted sm">{t('للكتب والدورات والملفات: اربط المنتج برابط التحميل (مثل Google Drive أو Dropbox). يظهر الرابط للعميل في صفحة طلبه بعد نجاح الدفع فقط، ولا يظهر في طلبات الدفع عند الاستلام. للمنتج بخيارات، اكتب الاسم «المنتج / الخيار».', 'For books, courses and files: link the product to its download. The customer sees it on their order page only after payment succeeds, never for cash on delivery. For an option, write "Product / Option".')}</p>
          {hasMore && <div className="db-tools">
            <input className="input st-in" placeholder={t('اسم المنتج كما في الصفحة', 'Product name as on the page')} value={newD.name} onChange={(e) => setNewD({ ...newD, name: e.target.value })} />
            <input className="input st-in" dir="ltr" placeholder="https://…" value={newD.url} onChange={(e) => setNewD({ ...newD, url: e.target.value })} />
            <input className="input st-in" placeholder={t('ملاحظة للعميل (اختياري)', 'Note for the customer (optional)')} value={newD.note} onChange={(e) => setNewD({ ...newD, note: e.target.value })} />
            <button className="btn btn-ghost sm" onClick={addDigital} aria-label={t('أضف منتجاً رقمياً', 'Add a digital product')} title={t('أضف منتجاً رقمياً', 'Add a digital product')}><Plus size={14} /></button>
          </div>}
          {!hasMore ? <p className="muted db-empty">{t('المنتجات الرقمية غير مفعّلة بعد على هذا الخادم.', 'Digital products are not switched on yet.')}</p> : digi.length === 0 ? <p className="muted db-empty">{t('لا منتجات رقمية بعد.', 'No digital products yet.')}</p> : digi.map((d) => (
            <div key={d.key} className="fl-item"><div className="fl-head"><b>{d.name}</b><span className="muted" dir="ltr">{d.url.replace(/^https:\/\//, '').slice(0, 60)}</span></div>
              <div className="db-tools"><button className="btn btn-ghost sm db-del" onClick={() => delDigital(d.key)}><Trash2 size={13} />{delAsk === 'd' + d.key ? t('اضغط مجدداً', 'Press again') : t('حذف', 'Delete')}</button></div></div>
          ))}
        </div>
      )}

      {view === 'report' && (
        <div className="db-main">
          <div className="db-tools"><select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90, 365].map((d) => <option key={d} value={d}>{t(`آخر ${d} يوماً`, `Last ${d} days`)}</option>)}</select></div>
          {!rep ? <p className="muted">…</p> : <>
            <div className="st-kpi">
              <div><b dir="ltr">{fmt(rep.revenue)}</b><span>{t('المبيعات (جنيه)', 'Sales (EGP)')}</span></div>
              <div><b>{rep.orders}</b><span>{t('طلبات', 'Orders')}</span></div>
              <div><b dir="ltr">{fmt(rep.orders ? rep.revenue / rep.orders : 0)}</b><span>{t('متوسط الطلب', 'Average order')}</span></div>
              <div><b>{rep.open}</b><span>{t('تنتظر التجهيز', 'To prepare')}</span></div>
            </div>
            {rep.by_day.length > 0 && <div className="st-bars">{(() => { const m = Math.max(...rep.by_day.map((d) => Number(d.revenue))) || 1; return rep.by_day.map((d) => <div key={d.day} title={`${d.day}: ${fmt(d.revenue)} · ${d.orders}`}><i style={{ height: `${Math.max(4, (Number(d.revenue) / m) * 100)}%` }} /></div>); })()}</div>}
            <div className="st-cols">
              <div><b>{t('الأكثر مبيعاً', 'Top products')}</b>{rep.top.length ? rep.top.map((x) => <div key={x.name} className="st-li"><span>{x.name}</span><span>{x.qty} · <span dir="ltr">{fmt(x.revenue)}</span></span></div>) : <p className="muted sm">—</p>}</div>
              <div><b>{t('الكوبونات', 'Coupons')}</b>{rep.coupons.length ? rep.coupons.map((x) => <div key={x.code} className="st-li"><span dir="ltr">{x.code}</span><span>{x.uses} · -<span dir="ltr">{fmt(x.discount)}</span></span></div>) : <p className="muted sm">—</p>}
                {wish && <><b style={{ marginTop: 10, display: 'block' }}>{t('الأكثر إضافة للمفضلة', 'Most wished for')}</b>{wish.length ? wish.map((x) => <div key={x.item} className="st-li"><span>{x.item}</span><span title={t('أُضيف · أُزيل', 'Added · removed')}>{x.adds} · {x.removes}</span></div>) : <p className="muted sm">{t('لم يُضف أحد منتجاً للمفضلة بعد.', 'No one has saved a product yet.')}</p>}</>}
                <b style={{ marginTop: 10, display: 'block' }}>{t('مخزون منخفض', 'Low stock')}</b>{rep.low.length ? rep.low.map((x) => <div key={x.name} className="st-li"><span>{x.name}</span><span>{x.qty}</span></div>) : <p className="muted sm">—</p>}</div>
            </div>
            {prof && prof.sales > 0 && (prof.known_sales > 0 ? (
              <div className="st-cols"><div>
                <b>{t('الربح من المنتجات', 'Profit on products')}</b>
                <div className="st-li"><span>{t('مبيعات المنتجات المعروفة تكلفتها', 'Sales of products with a known cost')}</span><span dir="ltr">{fmt(prof.known_sales)}</span></div>
                <div className="st-li"><span>{t('تكلفتها', 'Their cost')}</span><span dir="ltr">{fmt(prof.cost)}</span></div>
                <div className="st-li"><span><b>{t('الربح', 'Profit')}</b></span><span dir="ltr"><b>{fmt(prof.profit)}</b>{prof.margin != null ? ` · ${prof.margin}%` : ''}</span></div>
                <p className="muted sm">{t(`قبل خصم الكوبونات (${fmt(prof.discounts)}) وتكلفة التوصيل.`, `Before coupon discounts (${fmt(prof.discounts)}) and delivery cost.`)}{prof.missing.length ? ' ' + t('بلا تكلفة مسجلة: ', 'No cost entered for: ') + prof.missing.join('، ') : ''}</p>
              </div>
              <div><b>{t('الأعلى ربحاً', 'Most profitable')}</b>{prof.rows.slice(0, 8).map((x) => <div key={x.name} className="st-li"><span>{x.name}</span><span>{x.qty} · <span dir="ltr">{fmt(x.profit)}</span></span></div>)}</div></div>
            ) : <p className="muted sm">{t('لمعرفة الربح: اكتب تكلفة كل منتج في تبويب «المنتجات».', 'To see profit: enter each product\'s cost in the Products tab.')}</p>)}
            {expTotal != null && expTotal > 0 && (
              <div className="st-cols"><div>
                <b>{t('بعد المصروفات', 'After expenses')}</b>
                <div className="st-li"><span>{t('مصروفات المتجر في الفترة', 'Store expenses in the period')}</span><span dir="ltr">{fmt(expTotal)}</span></div>
                {prof && prof.known_sales > 0 && <div className="st-li"><span><b>{t('صافي الربح', 'Net profit')}</b></span><span dir="ltr"><b>{fmt(Math.round((prof.profit - expTotal) * 100) / 100)}</b></span></div>}
                <p className="muted sm">{prof && prof.known_sales > 0 ? t('الربح من المنتجات مطروحاً منه المصروفات المسجّلة في تبويب «المصروفات».', 'Profit on products minus the expenses recorded in the Expenses tab.') : t('اكتب تكلفة المنتجات ليظهر صافي الربح.', 'Enter product costs to see net profit.')}</p>
              </div></div>
            )}
            <p className="muted sm">{t(`بطاقة: ${rep.card} · عند الاستلام: ${rep.cod} · خصومات: ${fmt(rep.discounts)} · توصيل: ${fmt(rep.shipping)} · ضريبة: ${fmt(rep.tax)}`, `Card: ${rep.card} · COD: ${rep.cod} · Discounts: ${fmt(rep.discounts)} · Delivery: ${fmt(rep.shipping)} · Tax: ${fmt(rep.tax)}`)}</p>
          </>}
        </div>
      )}

      {view === 'coupons' && (
        <div className="db-main">
          {!newC && <div className="db-tools"><button className="btn btn-ghost sm" onClick={() => setNewC({ code: '', kind: 'percent', value: 10, min_total: 0, max_uses: null, once_per_phone: false, ends_at: null, enabled: true })}><Plus size={14} />{t('كود جديد', 'New code')}</button></div>}
          {newC && (
            <div className="db-add">
              <label>{t('الكود', 'Code')}<input className="input" dir="ltr" value={newC.code} onChange={(e) => setNewC({ ...newC, code: e.target.value.toUpperCase() })} /></label>
              <label>{t('النوع', 'Type')}<select value={newC.kind} onChange={(e) => setNewC({ ...newC, kind: e.target.value as Coupon['kind'] })}><option value="percent">{t('نسبة %', 'Percent %')}</option><option value="fixed">{t('مبلغ ثابت', 'Fixed amount')}</option><option value="shipping">{t('توصيل مجاني', 'Free delivery')}</option></select></label>
              {newC.kind !== 'shipping' && <label>{t('القيمة', 'Value')}<input className="input" type="number" min={0} value={newC.value} onChange={(e) => setNewC({ ...newC, value: Number(e.target.value) })} /></label>}
              <label>{t('أقل طلب', 'Minimum order')}<input className="input" type="number" min={0} value={newC.min_total} onChange={(e) => setNewC({ ...newC, min_total: Number(e.target.value) })} /></label>
              <label>{t('عدد مرات الاستخدام (فارغ = بلا حد)', 'Max uses (empty = no limit)')}<input className="input" type="number" min={1} value={newC.max_uses ?? ''} onChange={(e) => setNewC({ ...newC, max_uses: e.target.value ? Number(e.target.value) : null })} /></label>
              <label>{t('ينتهي في', 'Ends on')}<input className="input" type="date" value={newC.ends_at ? newC.ends_at.slice(0, 10) : ''} onChange={(e) => setNewC({ ...newC, ends_at: e.target.value ? e.target.value + 'T21:59:59Z' : null })} /></label>
              <label className="st-ck"><input type="checkbox" checked={newC.once_per_phone} onChange={(e) => setNewC({ ...newC, once_per_phone: e.target.checked })} />{t('مرة واحدة لكل رقم هاتف', 'Once per phone number')}</label>
              <label className="st-ck"><input type="checkbox" checked={newC.enabled} onChange={(e) => setNewC({ ...newC, enabled: e.target.checked })} />{t('مفعّل', 'Active')}</label>
              <div className="db-tools"><button className="btn btn-primary sm" onClick={saveCoupon}><Save size={14} />{t('حفظ', 'Save')}</button><button className="btn btn-ghost sm" onClick={() => setNewC(null)}>{t('إلغاء', 'Cancel')}</button></div>
            </div>
          )}
          {coupons.length === 0 && !newC ? <p className="muted db-empty">{t('لا أكواد خصم بعد.', 'No discount codes yet.')}</p> : coupons.map((c) => (
            <div key={c.id} className={'fl-item' + (c.enabled ? '' : ' off')}>
              <div className="fl-head"><b dir="ltr">{c.code}</b><span className="muted">{c.kind === 'percent' ? `${c.value}%` : c.kind === 'fixed' ? `${fmt(c.value)} EGP` : t('توصيل مجاني', 'Free delivery')}{c.min_total ? ` · ${t('من', 'from')} ${fmt(c.min_total)}` : ''} · {t('استُخدم', 'used')} {c.used || 0}{c.max_uses ? '/' + c.max_uses : ''}{c.ends_at ? ` · ${t('حتى', 'until')} ${c.ends_at.slice(0, 10)}` : ''}</span></div>
              <div className="db-tools"><button className="btn btn-ghost sm" onClick={() => setNewC(c)}>{t('تعديل', 'Edit')}</button><button className="btn btn-ghost sm db-del" onClick={() => c.id && delCoupon(c.id)}><Trash2 size={13} />{delAsk === 'c' + c.id ? t('اضغط مجدداً', 'Press again') : t('حذف', 'Delete')}</button></div>
            </div>
          ))}
        </div>
      )}

      {view === 'products' && <ProductsBox projectId={projectId} say={say} />}
      {view === 'expenses' && <ExpensesBox projectId={projectId} currency={store.currency || 'EGP'} />}
      {view === 'reviews' && <ReviewsBox projectId={projectId} say={say} />}

      {view === 'stock' && (
        <div className="db-main">
          <div className="db-tools">
            <button className="btn btn-ghost sm" onClick={fromPage}><Download size={14} />{t('اجلب المنتجات من الصفحة', 'Import products from the page')}</button>
            <input className="input st-in" placeholder={t('اسم المنتج كما في الصفحة', 'Product name as on the page')} value={newS.name} onChange={(e) => setNewS({ ...newS, name: e.target.value })} />
            <input className="input st-qty" type="number" min={0} placeholder={t('الكمية', 'Qty')} value={newS.qty} onChange={(e) => setNewS({ ...newS, qty: e.target.value })} />
            <button className="btn btn-ghost sm" onClick={addStock} aria-label={t('أضف إلى المخزون', 'Add to stock')} title={t('أضف إلى المخزون', 'Add to stock')}><Plus size={14} /></button>
          </div>
          <p className="muted sm">{t('للمقاسات والألوان: أضف سطراً لكل خيار باسم «المنتج / الخيار» كما يختاره العميل، مثل «تيشيرت / أحمر / L».', 'For sizes and colours: add one row per option named "Product / Option" as the customer picks it, e.g. "T-shirt / Red / L".')}</p>
          {branchList.length > 0 && <p className="muted sm">{t('لكل فرع كميته، والمجموع هو ما يبيعه الموقع. الطلب المدفوع يُخصم من الفرع الأكثر رصيداً أولاً، والمرتجع يعود إليه؛ انقل الكميات بين الفروع بتعديل الأرقام.', 'Each branch has its own quantity; the total is what the site sells. A paid order comes out of the branch with the most stock first and a return goes back to it; move stock between branches by editing the numbers.')}</p>}
          <p className="muted sm">{t('المنتج المتتبَّع ينقص تلقائياً مع كل طلب مدفوع أو عند الاستلام، ويُرفض الطلب إذا نفد، ويعود المخزون عند إلغاء الطلب.', 'Tracked products go down with each paid or COD order, orders are refused when sold out, and cancelling returns the stock.')}</p>
          {stock.length === 0 ? <p className="muted db-empty">{t('لا منتجات في المخزون بعد.', 'No stock yet.')}</p> : (
            <div className="db-tb"><table><thead><tr><th>{t('المنتج', 'Product')}</th><th>{t('تتبّع', 'Track')}</th>{branchList.map((b) => <th key={b}>{b}</th>)}<th>{branchList.length ? t('المجموع', 'Total') : t('الكمية', 'Qty')}</th><th /></tr></thead><tbody>
              {stock.map((s) => (
                <tr key={s.key} className={s.track && s.qty <= store.low_stock ? 'on' : ''}>
                  <td>{s.name}</td>
                  <td><input type="checkbox" checked={s.track} onChange={(e) => setQty(s, s.qty, e.target.checked)} /></td>
                  {branchList.map((b) => { const cur = s.branch_qty && Object.keys(s.branch_qty).length ? Number(s.branch_qty[b] ?? 0) : b === branchList[0] ? s.qty : 0; return <td key={b + ':' + s.qty}><input className="input st-qty" type="number" min={0} defaultValue={cur} aria-label={b} onBlur={(e) => Number(e.target.value) !== cur && setBranchQty(s, b, Number(e.target.value))} /></td>; })}
                  <td>{branchList.length ? <b>{s.qty}</b> : <input className="input st-qty" type="number" min={0} defaultValue={s.qty} onBlur={(e) => Number(e.target.value) !== s.qty && setQty(s, Number(e.target.value))} />}</td>
                  <td><button className="btn btn-ghost sm db-del" onClick={() => delStock(s.key)}><Trash2 size={13} />{delAsk === 's' + s.key ? t('مجدداً', 'Again') : ''}</button></td>
                </tr>
              ))}
            </tbody></table></div>
          )}
        </div>
      )}

      {view === 'settings' && (
        <div className="fl-ed">
          <label className="st-ck"><input type="checkbox" checked={store.cod} onChange={(e) => setStore({ ...store, cod: e.target.checked })} />{t('الدفع عند الاستلام (يظهر زر الطلب في الموقع حتى بدون الدفع الإلكتروني)', 'Cash on delivery (order buttons show even without online payment)')}</label>
          <div className="fl-sec"><b>{t('مناطق التوصيل', 'Delivery areas')}</b>
            {store.zones.map((z, i) => (
              <div key={i} className="fl-row">
                <input className="input" placeholder={t('المنطقة', 'Area')} value={z.name} onChange={(e) => setStore({ ...store, zones: store.zones.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                <input className="input" type="number" min={0} placeholder={t('رسوم التوصيل', 'Fee')} value={z.fee} onChange={(e) => setStore({ ...store, zones: store.zones.map((x, k) => (k === i ? { ...x, fee: e.target.value } : x)) })} />
                <input className="input" type="number" min={0} placeholder={t('مجاناً فوق (اختياري)', 'Free over (optional)')} value={z.free_over ?? ''} onChange={(e) => setStore({ ...store, zones: store.zones.map((x, k) => (k === i ? { ...x, free_over: e.target.value } : x)) })} />
                <button className="btn btn-ghost sm" onClick={() => setStore({ ...store, zones: store.zones.filter((_, k) => k !== i) })}><Trash2 size={13} /></button>
              </div>
            ))}
            <button className="btn btn-ghost sm" onClick={() => setStore({ ...store, zones: [...store.zones, { name: '', fee: '' }] })}><Plus size={13} />{t('منطقة', 'Area')}</button>
            <p className="muted sm">{t('إذا أضفت مناطق، يختار العميل منطقته ويُضاف رسمها للإجمالي.', 'With areas set, the customer picks one and its fee is added.')}</p>
          </div>
          <div className="fl-sec"><b>{t('الضريبة والحد الأدنى', 'Tax and minimum')}</b>
            <div className="fl-row">
              <label>{t('نسبة الضريبة %', 'Tax rate %')}<input className="input" type="number" min={0} max={30} value={store.tax_rate} onChange={(e) => setStore({ ...store, tax_rate: Number(e.target.value) })} /></label>
              <label>{t('أقل قيمة للطلب', 'Minimum order')}<input className="input" type="number" min={0} value={store.min_order} onChange={(e) => setStore({ ...store, min_order: Number(e.target.value) })} /></label>
              <label>{t('تنبيه المخزون عند', 'Low-stock alert at')}<input className="input" type="number" min={0} value={store.low_stock} onChange={(e) => setStore({ ...store, low_stock: Number(e.target.value) })} /></label>
            </div>
            <label>{t('الفروع أو المخازن (افصل بفاصلة، حتى 10)', 'Branches or warehouses (comma separated, up to 10)')}<input className="input" dir="auto" placeholder={t('مثل: مدينة نصر، المعادي', 'e.g. Nasr City, Maadi')} defaultValue={(store.branches || []).join('، ')} onBlur={(e) => setStore({ ...store, branches: cleanBranches(e.target.value) })} /></label>
            <label className="st-ck"><input type="checkbox" checked={store.tax_included} onChange={(e) => setStore({ ...store, tax_included: e.target.checked })} />{t('الأسعار في الصفحة شاملة الضريبة', 'Page prices include tax')}</label>
          </div>
          {hasMore && <>
            <div className="fl-sec"><b>{t('العملة', 'Currency')}</b>
              <select value={store.currency} onChange={(e) => setStore({ ...store, currency: e.target.value })}>{CURS.map((c) => <option key={c}>{c}</option>)}</select>
              <p className="muted sm">{t('اكتب الأسعار في الصفحة بهذه العملة. Paymob يقبل الجنيه المصري فقط، وبعملة أخرى يعمل الدفع عبر Stripe، أو PayPal بالدولار واليورو والجنيه الإسترليني والدولار الكندي والأسترالي (من تبويب «الربط»)، أو الدفع عند الاستلام.', 'Write page prices in this currency. Paymob takes Egyptian pounds only; with another currency, use Stripe, or PayPal in USD, EUR, GBP, CAD or AUD (Integrations tab), or cash on delivery.')}</p>
            </div>
            <div className="fl-sec"><b>{t('شركات الشحن وروابط التتبع', 'Carriers and tracking links')}</b>
              {(store.carriers || []).map((c, i) => (
                <div key={i} className="fl-row">
                  <input className="input" placeholder={t('اسم الشركة', 'Carrier name')} value={c.name} onChange={(e) => setStore({ ...store, carriers: store.carriers.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                  <input className="input" dir="ltr" placeholder="https://carrier.com/track?n={n}" value={c.url} onChange={(e) => setStore({ ...store, carriers: store.carriers.map((x, k) => (k === i ? { ...x, url: e.target.value } : x)) })} />
                  <button className="btn btn-ghost sm" onClick={() => setStore({ ...store, carriers: store.carriers.filter((_, k) => k !== i) })}><Trash2 size={13} /></button>
                </div>
              ))}
              <button className="btn btn-ghost sm" onClick={() => setStore({ ...store, carriers: [...(store.carriers || []), { name: '', url: '' }] })}><Plus size={13} />{t('شركة', 'Carrier')}</button>
              <p className="muted sm">{t('ضع {n} مكان رقم الشحنة في الرابط. عندما تكتب رقم الشحنة واسم الشركة في الطلب، يظهر للعميل زر «تتبّع الشحنة».', 'Put {n} where the tracking number goes. When an order has that carrier and a number, the customer gets a Track button.')}</p>
            </div>
            <div className="fl-sec"><b>{t('المرتجعات وتذكير السلة', 'Returns and cart reminders')}</b>
              <label>{t('مدة الإرجاع بالأيام بعد التسليم (0 = لا إرجاع)', 'Return window in days after delivery (0 = no returns)')}<input className="input" type="number" min={0} max={90} value={store.returns_days} onChange={(e) => setStore({ ...store, returns_days: Number(e.target.value) })} /></label>
              <label className="st-ck"><input type="checkbox" checked={store.cart_reminder} onChange={(e) => setStore({ ...store, cart_reminder: e.target.checked })} />{t('اعرض على العميل خيار «ذكّرني مرة واحدة بالبريد إن لم أكمل الدفع». يصل تذكير واحد فقط لمن اختاره، بعد ساعتين على الأقل.', 'Offer customers "email me once if I do not finish paying". Only those who tick it get one reminder, at least two hours later.')}</label>
            </div>
          </>}
          <div className="db-tools"><button className="btn btn-primary sm" onClick={saveStore}><Save size={14} />{t('حفظ', 'Save')}</button></div>
        </div>
      )}
    </div>
  );
}

const RST: Record<string, [string, string]> = { requested: ['جديد', 'New'], approved: ['مقبول', 'Approved'], rejected: ['مرفوض', 'Rejected'], refunded: ['تم الاسترداد', 'Refunded'] };
function ReturnRow({ r, order, t, onDecide }: { r: Ret; order?: Order; t: (a: string, b: string) => string; onDecide: (r: Ret, s: 'approved' | 'rejected' | 'refunded', amount: string, restock: boolean, note: string) => void }) {
  const { day } = useUI();
  const owed = returnOwed(r.items, order);
  const [amount, setAmount] = useState(String(r.amount ?? owed));
  const [restock, setRestock] = useState(!r.restocked);
  const [note, setNote] = useState(r.note || '');
  const open = r.status === 'requested' || r.status === 'approved';
  return (
    <div className={'st-o ' + r.status}>
      <div className="st-oh"><b>#{r.ref.slice(2, 10).toUpperCase()}</b><span>{r.items.map((i) => `${i.qty} × ${i.name}`).join('، ')}</span><em>{t(...(RST[r.status] || [r.status, r.status]))}</em></div>
      <div className="muted sm">{r.reason} · {day(r.created_at, true)}{r.amount != null ? ` · ${fmt(r.amount)}` : ''}{r.restocked ? ' · ' + t('أُعيد للمخزون', 'restocked') : ''}</div>
      {open && <div className="fl-row">
        <input className="input st-qty" type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={t('المبلغ المسترد', 'Refund amount')} />
        <label className="st-ck"><input type="checkbox" checked={restock} disabled={r.restocked} onChange={(e) => setRestock(e.target.checked)} />{t('أعد للمخزون', 'Restock')}</label>
        <input className="input" placeholder={t('ملاحظة للعميل', 'Note for the customer')} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>}
      {open && <div className="db-tools">
        {r.status === 'requested' && <button className="btn btn-ghost sm" onClick={() => onDecide(r, 'approved', amount, restock, note)}>{t('اقبل', 'Approve')}</button>}
        <button className="btn btn-primary sm" onClick={() => onDecide(r, 'refunded', amount, restock, note)}>{t('سجّل الاسترداد', 'Record refund')}</button>
        <button className="btn btn-ghost sm db-del" onClick={() => onDecide(r, 'rejected', '', false, note)}>{t('ارفض', 'Reject')}</button>
      </div>}
    </div>
  );
}
