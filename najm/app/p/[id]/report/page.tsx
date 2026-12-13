'use client';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Ev = { id: number; type: string; data: Record<string, unknown> | null; total: number | null; status: string; created_at: string };
type Period = '7' | '30' | '90' | 'month';
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const txt = (v: unknown) => (v == null ? '' : String(v).trim());

function itemsOf(d: Record<string, unknown>): { name: string; qty: number }[] {
  const it = d.items ?? d.cart ?? d.products;
  if (!Array.isArray(it)) return [];
  return it.slice(0, 100).map((x) => {
    if (x && typeof x === 'object') { const o = x as Record<string, unknown>; const q = Number(o.qty ?? o.quantity ?? o.count ?? 1); return { name: txt(o.name ?? o.title ?? o.product) || '-', qty: Number.isFinite(q) && q > 0 ? q : 1 }; }
    return { name: txt(x) || '-', qty: 1 };
  });
}

/** A printable business report for one period: orders, sales, paid and unpaid, bookings, messages, reviews, visits and best sellers. Save as PDF from the print dialog. */
export default function Report() {
  const { t, day } = useUI(); const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState(''); const [logo, setLogo] = useState('');
  const [period, setPeriod] = useState<Period>('30');
  const [events, setEvents] = useState<Ev[] | null>(null); const [miss, setMiss] = useState(false);
  const range = useMemo(() => {
    const end = new Date();
    const start = period === 'month' ? new Date(end.getFullYear(), end.getMonth(), 1) : new Date(end.getTime() - Number(period) * 86400000);
    return { start, end };
  }, [period]);
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace(`/login?next=/p/${id}/report`); return; }
      const { data: proj } = await s.from('najm_projects').select('id,name,memory,owner').eq('id', id).eq('owner', u.user.id).maybeSingle();
      if (!proj) { setMiss(true); return; }
      const m = (proj.memory || {}) as Record<string, unknown>;
      setName(proj.name); setLogo(txt(m.logo) || txt(m.seo_icon));
      setEvents(null);
      const { data } = await s.from('najm_events').select('id,type,data,total,status,created_at').eq('project_id', id).gte('created_at', range.start.toISOString()).order('id', { ascending: false }).limit(5000);
      setEvents(((data as Ev[]) || []).filter((e) => (e.data as Record<string, unknown> | null)?.test !== true));
    })();
  }, [id, router, range]);

  if (miss) return <main className="wrap" style={{ padding: '60px 0' }}><div className="card"><p>{t('لم نجد هذا المشروع، أو أنه لا يخص حسابك.', 'This project was not found, or it is not in your account.')}</p></div></main>;
  const ev = events || [];
  const orders = ev.filter((e) => e.type === 'order');
  const sales = orders.reduce((a, e) => a + (Number(e.total) || 0), 0);
  const paid = orders.filter((e) => e.data?.paid === true).reduce((a, e) => a + (Number(e.total) || 0), 0);
  const unpaidList = orders.filter((e) => e.data?.paid !== true && e.status !== 'done' && Number(e.total) > 0);
  const unpaid = unpaidList.reduce((a, e) => a + (Number(e.total) || 0), 0);
  const reviews = ev.filter((e) => e.type === 'review');
  const avg = reviews.length ? (reviews.reduce((a, e) => a + (Number(e.data?.rating) || 0), 0) / reviews.length).toFixed(1) : '–';
  const top = Object.entries(orders.flatMap((e) => itemsOf(e.data || {})).reduce<Record<string, number>>((a, x) => { a[x.name] = (a[x.name] || 0) + x.qty; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const kpis: [string, string, string][] = [
    ['الطلبات', 'Orders', String(orders.length)], ['المبيعات', 'Sales', money(sales)], ['المدفوع', 'Paid', money(paid)], ['لم يُدفع', 'Unpaid', money(unpaid)],
    ['الحجوزات', 'Bookings', String(ev.filter((e) => e.type === 'booking').length)], ['الرسائل', 'Messages', String(ev.filter((e) => e.type === 'contact' || e.type === 'whatsapp').length)],
    ['التقييمات', 'Reviews', `${reviews.length} · ${avg}`], ['الزيارات', 'Visits', String(ev.filter((e) => e.type === 'visit').length)],
  ];
  return (
    <main className="rep-wrap">
      <style>{`
        .rep-wrap{min-height:100vh;background:var(--bg);padding:28px 14px 60px}
        .rep-bar{max-width:820px;margin:0 auto 14px;display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;align-items:center}
        .rep{max-width:820px;margin:0 auto;background:#fff;color:#1A0B3D;border-radius:18px;border:1px solid #ece8f5;padding:36px 40px;font-size:14.5px;line-height:1.7}
        .rep-h{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #1A0B3D;padding-bottom:18px;margin-bottom:20px}
        .rep-h img{max-height:56px;max-width:170px;object-fit:contain;display:block;margin-bottom:6px}
        .rep-h h1{font-size:22px;margin:0}.rep small{color:#6B6380}
        .rep-k{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:22px}
        .rep-k div{border:1px solid #ece8f5;border-radius:12px;padding:12px}.rep-k b{display:block;font-size:20px}
        .rep table{width:100%;border-collapse:collapse;margin-top:8px}.rep th,.rep td{border-bottom:1px solid #ece8f5;padding:8px 6px;text-align:start;font-size:13.5px}
        .rep h2{font-size:16px;margin:22px 0 4px}
        @media (max-width:640px){.rep{padding:22px 18px}.rep-k{grid-template-columns:repeat(2,1fr)}}
        @media print{.rep-bar{display:none}.rep-wrap{background:#fff;padding:0}.rep{border:0;border-radius:0;max-width:none;padding:0}}
      `}</style>
      <div className="rep-bar">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {([['7', 'آخر 7 أيام', 'Last 7 days'], ['30', 'آخر 30 يوماً', 'Last 30 days'], ['month', 'هذا الشهر', 'This month'], ['90', 'آخر 90 يوماً', 'Last 90 days']] as const).map(([k, a, b]) => (
            <button key={k} className={period === k ? 'btn btn-dark sm' : 'btn btn-ghost sm'} onClick={() => setPeriod(k)}>{t(a, b)}</button>
          ))}
        </div>
        <button className="btn btn-mint sm" disabled={!events} onClick={() => window.print()}>{t('احفظ PDF أو اطبع', 'Save PDF or print')}</button>
      </div>
      <div className="rep" dir="rtl">
        <div className="rep-h">
          <div>{logo && /^https:\/\//.test(logo) ? <img src={logo} alt="" /> : null}<h1 dir="auto">{name || '…'}</h1><small>{t('تقرير النشاط', 'Business report')}</small></div>
          <div style={{ textAlign: 'end' }}><b>{day(range.start)}</b><br /><small>{t('حتى', 'to')}</small><br /><b>{day(range.end)}</b></div>
        </div>
        {events === null ? <p>{t('جارٍ التحميل…', 'Loading…')}</p> : <>
          <div className="rep-k">{kpis.map(([a, b, v]) => <div key={a}><small>{t(a, b)}</small><b dir="ltr">{v}</b></div>)}</div>
          <h2>{t('الأكثر طلباً', 'Best sellers')}</h2>
          {top.length ? <table><thead><tr><th>{t('المنتج', 'Item')}</th><th>{t('الكمية', 'Qty')}</th></tr></thead><tbody>{top.map(([n, q]) => <tr key={n}><td dir="auto">{n}</td><td>{q}</td></tr>)}</tbody></table> : <small>{t('لا توجد أصناف مسجلة في الطلبات لهذه الفترة.', 'No items recorded in orders for this period.')}</small>}
          <h2>{t('طلبات لم تُدفع', 'Unpaid orders')}</h2>
          {unpaidList.length ? <table><thead><tr><th>{t('الطلب', 'Order')}</th><th>{t('العميل', 'Customer')}</th><th>{t('المبلغ', 'Total')}</th><th>{t('التاريخ', 'Date')}</th></tr></thead>
            <tbody>{unpaidList.slice(0, 50).map((e) => <tr key={e.id}><td>#{e.id}</td><td dir="auto">{txt(e.data?.name ?? e.data?.customer) || '–'}</td><td dir="ltr">{money(Number(e.total) || 0)}</td><td>{day(e.created_at)}</td></tr>)}</tbody></table>
            : <small>{t('لا طلبات غير مدفوعة في هذه الفترة.', 'No unpaid orders in this period.')}</small>}
          <p style={{ marginTop: 26 }}><small>{t('أُعدّ هذا التقرير من بيانات موقعك على نجم. الطلبات التجريبية غير محسوبة.', 'Prepared from your site data on Najm. Test orders are not counted.')}</small></p>
        </>}
      </div>
    </main>
  );
}
