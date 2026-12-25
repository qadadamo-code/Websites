'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Ev = { id: number; type: string; data: Record<string, unknown>; total: number | null; status: string; created_at: string };
type Proj = { id: string; name: string; memory: Record<string, unknown> | null; owner: string };
type Line = { name: string; qty: number | null; price: number | null };

const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : null; };
const txt = (v: unknown) => (v == null ? '' : String(v).trim());
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Order lines from whatever the site sent: an array of items, or plain text with one item per line. */
function linesOf(d: Record<string, unknown>): Line[] {
  const it = d.items ?? d.cart ?? d.products;
  if (Array.isArray(it)) return it.slice(0, 100).map((x) => {
    if (x && typeof x === 'object') { const o = x as Record<string, unknown>; return { name: txt(o.name ?? o.title ?? o.item ?? o.product) || '-', qty: num(o.qty ?? o.quantity ?? o.count ?? o.q), price: num(o.price ?? o.unit_price ?? o.unitPrice ?? o.p) }; }
    return { name: txt(x), qty: null, price: null };
  });
  const s = txt(it ?? d.details ?? d.order ?? d.message);
  return s ? s.split(/\n|،|,(?!\d)/).map((x) => x.trim()).filter(Boolean).slice(0, 100).map((name) => ({ name, qty: null, price: null })) : [];
}

export default function Invoice() {
  const { t } = useUI();
  const { id, eid } = useParams<{ id: string; eid: string }>();
  const router = useRouter();
  const [p, setP] = useState<Proj | null>(null);
  const [e, setE] = useState<Ev | null>(null);
  const [miss, setMiss] = useState(false);

  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace(`/login?next=/p/${id}/invoice/${eid}`); return; }
      const [{ data: proj }, { data: ev }] = await Promise.all([
        s.from('najm_projects').select('id,name,memory,owner').eq('id', id).eq('owner', u.user.id).maybeSingle(),
        s.from('najm_events').select('id,type,data,total,status,created_at').eq('project_id', id).eq('id', Number(eid)).maybeSingle(),
      ]);
      if (!proj || !ev || ev.type !== 'order') { setMiss(true); return; }
      setP(proj as Proj); setE(ev as Ev);
    })();
  }, [id, eid, router]);

  if (miss) return <main className="wrap" style={{ padding: '60px 0' }}><div className="card"><p>{t('لم نجد هذا الطلب، أو أنه لا يخص حسابك.', 'This order was not found, or it is not in your account.')}</p></div></main>;
  if (!p || !e) return <main className="wrap" style={{ padding: '60px 0' }}><p className="muted">…</p></main>;

  const m = p.memory || {};
  const d = e.data || {};
  const logo = txt(m.logo) || txt(m.seo_icon);
  const lines = linesOf(d);
  const priced = lines.some((l) => l.price != null);
  const sum = lines.reduce((a, l) => a + (l.price != null ? l.price * (l.qty ?? 1) : 0), 0);
  const total = e.total != null ? Number(e.total) : priced ? sum : null;
  const dt = new Date(e.created_at);
  const no = 'INV-' + dt.toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(e.id).padStart(5, '0');
  const cust: [string, string, string][] = [
    ['الاسم', 'Name', txt(d.name ?? d.customer)], ['الهاتف', 'Phone', txt(d.phone ?? d.mobile)],
    ['العنوان', 'Address', txt(d.address)], ['ملاحظات', 'Notes', txt(d.notes)],
  ];
  const paid = d.paid === true;

  return (
    <main className="inv-wrap">
      <style>{`
        .inv-wrap{min-height:100vh;background:var(--bg);padding:28px 14px 60px}
        .inv-bar{max-width:780px;margin:0 auto 14px;display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap}
        .inv{max-width:780px;margin:0 auto;background:#fff;color:#1A0B3D;border-radius:18px;border:1px solid #ece8f5;padding:38px 40px;font-size:14.5px;line-height:1.7}
        .inv-h{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;border-bottom:2px solid #1A0B3D;padding-bottom:20px;margin-bottom:22px}
        .inv-h img{max-height:64px;max-width:180px;object-fit:contain;display:block;margin-bottom:8px}
        .inv-h h1{font-size:22px;margin:0}.inv-h small{color:#6B6380;display:block}
        .inv-meta{text-align:end}.inv-meta b{font-size:20px;display:block;margin-bottom:4px}
        .inv-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin-bottom:22px}
        .inv-grid span{color:#6B6380}
        .inv table{width:100%;border-collapse:collapse;margin:8px 0 18px}
        .inv th{background:#F5F2FB;text-align:start;padding:10px;font-size:13px;color:#4a4360}
        .inv td{padding:10px;border-bottom:1px solid #ece8f5;vertical-align:top}
        .inv .n{text-align:end;white-space:nowrap}
        .inv-tot{display:flex;justify-content:flex-end}.inv-tot div{min-width:240px;display:flex;justify-content:space-between;border-top:2px solid #1A0B3D;padding-top:10px;font-size:18px;font-weight:700}
        .inv-paid{display:inline-block;background:#E7FBF3;color:#0b7a58;border-radius:8px;padding:2px 10px;font-size:13px;font-weight:600;margin-top:6px}
        .inv-foot{margin-top:30px;color:#6B6380;font-size:12.5px;text-align:center}
        @media(max-width:600px){.inv{padding:24px 18px}.inv-h{flex-direction:column}.inv-meta{text-align:start}.inv-grid{grid-template-columns:1fr}}
        @media print{body *{visibility:hidden!important}.inv,.inv *{visibility:visible!important}.inv{position:absolute;top:0;left:0;right:0;border:0;border-radius:0;max-width:none;padding:0}@page{margin:14mm}}
      `}</style>
      <div className="inv-bar">
        <a className="btn btn-ghost sm" href={`/p/${id}`}>{t('العودة إلى الطلبات', 'Back to orders')}</a>
        <button className="btn btn-mint sm" onClick={() => window.print()}>{t('طباعة أو حفظ PDF', 'Print or save as PDF')}</button>
      </div>
      <div className="inv" dir="rtl">
        <div className="inv-h">
          <div>
            {logo && <img src={logo} alt="" />}
            <h1>{p.name}</h1>
            {txt(m.address) && <small>{txt(m.address)}</small>}
            {txt(m.phone) && <small dir="ltr" style={{ textAlign: 'end' }}>{txt(m.phone)}</small>}
          </div>
          <div className="inv-meta">
            <b>فاتورة <small style={{ display: 'inline', fontSize: 13 }}>Invoice</small></b>
            <div>رقم الفاتورة: <span dir="ltr">{no}</span></div>
            <div>التاريخ: <span dir="ltr">{dt.toLocaleDateString('en-GB', { timeZone: 'Africa/Cairo' })}</span></div>
            {paid && <span className="inv-paid">مدفوعة{txt(d.method) ? ' · ' + txt(d.method) : ''}</span>}
          </div>
        </div>
        <div className="inv-grid">
          {cust.filter(([, , v]) => v).map(([ar, , v]) => <div key={ar}><span>{ar}: </span>{v}</div>)}
          {txt(d.ref) && <div><span>مرجع الدفع: </span><span dir="ltr">{txt(d.ref)}</span></div>}
        </div>
        <table>
          <thead><tr><th>الصنف</th><th className="n">الكمية</th><th className="n">سعر الوحدة</th><th className="n">الإجمالي</th></tr></thead>
          <tbody>
            {lines.length ? lines.map((l, i) => (
              <tr key={i}><td>{l.name}</td><td className="n">{l.qty ?? (l.price != null ? 1 : '')}</td><td className="n">{l.price != null ? money(l.price) : ''}</td><td className="n">{l.price != null ? money(l.price * (l.qty ?? 1)) : ''}</td></tr>
            )) : <tr><td colSpan={4}>طلب من الموقع</td></tr>}
          </tbody>
        </table>
        {total != null && <div className="inv-tot"><div><span>الإجمالي</span><span dir="ltr">{money(total)} جنيه</span></div></div>}
        <div className="inv-foot">شكراً لتعاملكم مع {p.name}</div>
      </div>
    </main>
  );
}
