'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Ban, Eye, RefreshCw } from 'lucide-react';
import { useApp, fmt, ago } from '@/lib/ctx';
import { rpc } from '@/lib/api';
import { Top, Sheet, Spin, Skel, Avatar, Stars, Empty, TradeIcon } from '@/components/ui';
import { StatusPill } from '@/components/order';
import { MapView } from '@/components/Map';
import { useNeedLogin, Loading } from '@/components/guard';

const A = (action: string, p: any = {}) => rpc('tam_admin', { p_action: action, p });

function useLoad<T>(action: string, p: any, deps: any[] = []) {
  const [d, setD] = useState<T | null>(null); const { fail } = useApp();
  const load = () => A(action, p).then(setD).catch(fail);
  useEffect(() => { setD(null); load(); }, deps); // eslint-disable-line
  return { d, load };
}

function Stats() {
  const { L, trades, lang } = useApp(); const { d } = useLoad<any>('stats', {});
  if (!d) return <Skel h={90} n={3} />;
  const card = (t: string, v: any, sub?: string) => <div className="card"><div className="tiny muted">{t}</div><b className="num" style={{ fontSize: 26 }}>{v}</b>{sub && <div className="tiny muted">{sub}</div>}</div>;
  const max = Math.max(1, ...d.daily.map((x: any) => x.n));
  return (
    <div className="col gap16">
      <div className="adm-grid">
        {card(L('إجمالي الشغل المكتمل', 'GMV'), fmt(d.gmv), `${L('آخر 7 أيام', 'last 7d')} ${fmt(d.gmv_7d)}`)}
        {card(L('العمولات', 'Commission'), fmt(d.commission))}
        {card(L('زباين', 'Customers'), fmt(d.users))}
        {card(L('حرفيين متاحين الآن', 'Pros online'), fmt(d.online), `${L('موثّق', 'approved')} ${fmt(d.pros?.approved || 0)} · ${L('مستني', 'pending')} ${fmt(d.pros?.pending || 0)}`)}
        {card(L('طلبات مفتوحة', 'Open requests'), fmt(d.orders?.open || 0), `${L('مكتملة', 'completed')} ${fmt(d.orders?.completed || 0)}`)}
        {card(L('نسبة الإلغاء', 'Cancel rate'), `${d.cancel_rate}%`)}
        {card(L('شحن مستني', 'Top-ups pending'), fmt(d.topups_pending))}
        {card(L('شكاوى مفتوحة', 'Open reports'), fmt(d.disputes_open))}
      </div>
      <div className="card"><b className="small">{L('الطلبات آخر 14 يوم', 'Requests, last 14 days')}</b>
        <div className="row" style={{ alignItems: 'flex-end', height: 120, gap: 4, marginTop: 10 }}>
          {d.daily.length === 0 && <span className="muted small">—</span>}
          {d.daily.map((x: any) => <div key={x.d} title={`${x.d}: ${x.n}`} style={{ flex: 1, height: `${(x.n / max) * 100}%`, minHeight: 4, background: 'var(--brand)', borderRadius: 6 }} />)}
        </div></div>
      <div className="card col gap6"><b className="small">{L('حسب الصنعة', 'By trade')}</b>
        {d.by_trade.map((x: any) => { const t = trades.find((y) => y.id === x.trade); return (
          <div key={x.trade} className="row between small"><span className="row gap6"><TradeIcon name={t?.icon} size={16} />{t ? (lang === 'ar' ? t.ar : t.en) : x.trade}</span><span className="num">{x.n} · {L('متوسط', 'avg')} {fmt(x.avg)}</span></div>); })}</div>
    </div>
  );
}

function Pros() {
  const { L, lang, trades, fail, toast } = useApp(); const [f, setF] = useState('pending');
  const { d, load } = useLoad<any[]>('pros', f === 'all' ? {} : { status: f }, [f]);
  const [docs, setDocs] = useState<any>(null); const [who, setWho] = useState<any>(null); const [why, setWhy] = useState(''); const [busy, setBusy] = useState(false);
  const set = async (id: string, status: string, reason = '') => { setBusy(true); try { await A('pro_status', { id, status, reason }); toast(L('اتحدث', 'Updated')); setWho(null); load(); } catch (e) { fail(e); } finally { setBusy(false); } };
  return (
    <div className="col gap16">
      <div className="seg">{[['pending', L('مستنيين', 'Pending')], ['approved', L('موثّقين', 'Approved')], ['rejected', L('مرفوضين', 'Rejected')], ['all', L('الكل', 'All')]].map(([k, t]) => <button key={k} aria-pressed={f === k} onClick={() => setF(k)}>{t}</button>)}</div>
      {!d ? <Skel /> : d.length === 0 ? <Empty title={L('مفيش', 'None')} /> : d.map((p) => (
        <div key={p.id} className="card col gap6">
          <div className="row"><Avatar src={p.photo} name={p.name} /><div className="grow"><b>{p.name}</b><div className="small muted num" dir="ltr" style={{ textAlign: 'start' }}>{p.phone}</div></div><span className="pill">{p.status}</span></div>
          <div className="row wrap gap4">{(p.trades || []).map((t: string) => { const x = trades.find((y) => y.id === t); return <span key={t} className="pill">{x ? (lang === 'ar' ? x.ar : x.en) : t}</span>; })}</div>
          <div className="small muted">{p.years} {L('سنة', 'yrs')} · {p.areas || '—'} · {L('رصيد', 'balance')} <span className="num">{fmt(p.balance)}</span> · {L('إلغاءات', 'cancels')} <span className="num">{p.cancel_n}</span></div>
          {p.bio && <p className="small" style={{ margin: 0 }} dir="auto">{p.bio}</p>}
          <div className="row gap6 wrap">
            <button className="btn ghost sm" onClick={async () => { setDocs({ loading: true }); try { setDocs(await A('pro_docs', { id: p.id })); } catch (e) { fail(e); setDocs(null); } }}><Eye size={16} />{L('المستندات', 'Documents')}</button>
            {p.status !== 'approved' && <button className="btn ok sm" disabled={busy} onClick={() => set(p.id, 'approved')}><CheckCircle2 size={16} />{L('وثّق', 'Approve')}</button>}
            {p.status !== 'rejected' && <button className="btn bad sm" disabled={busy} onClick={() => { setWho(p); setWhy(''); }}><XCircle size={16} />{p.status === 'approved' ? L('إيقاف', 'Suspend') : L('رفض', 'Reject')}</button>}
          </div>
        </div>))}
      <Sheet open={!!docs} onClose={() => setDocs(null)} title={L('مستندات التوثيق', 'Verification documents')}>
        {docs?.loading ? <Skel /> : <div className="col gap6">{docs && Object.entries(docs).map(([k, v]) => <div key={k}><div className="small bold">{k}</div><img src={String(v)} alt={k} style={{ borderRadius: 14, width: '100%' }} /></div>)}
          {docs && !Object.keys(docs).length && <p className="muted">{L('مفيش مستندات', 'No documents')}</p>}</div>}
      </Sheet>
      <Sheet open={!!who} onClose={() => setWho(null)} title={L('السبب', 'Reason')}>
        <div className="col gap16"><textarea className="input" dir="auto" value={why} onChange={(e) => setWhy(e.target.value)} placeholder={L('هيظهر للحرفي', 'Shown to the pro')} />
          <button className="btn bad block" disabled={busy} onClick={() => set(who.id, who.status === 'approved' ? 'suspended' : 'rejected', why)}>{busy && <Spin />}{L('تأكيد', 'Confirm')}</button></div>
      </Sheet>
    </div>
  );
}

function Orders() {
  const { L, lang } = useApp(); const [f, setF] = useState('');
  const { d } = useLoad<any[]>('orders', f ? { status: f } : {}, [f]);
  return (
    <div className="col gap16">
      <select className="input" value={f} onChange={(e) => setF(e.target.value)}>
        <option value="">{L('كل الحالات', 'All statuses')}</option>{['open', 'accepted', 'on_way', 'arrived', 'working', 'done', 'completed', 'cancelled', 'expired'].map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      {!d ? <Skel /> : d.length === 0 ? <Empty title={L('مفيش', 'None')} /> : d.map((o) => (
        <Link key={o.id} href={`/order/${o.id}`} className="card row" style={{ padding: 12 }}>
          <div className="grow col gap4" style={{ minWidth: 0 }}>
            <div className="row between"><b className="ellipsis"><span className="muted num">#{o.code}</span> {o.title}</b><span className="tiny muted">{ago(o.created_at, lang)}</span></div>
            <div className="row gap6 wrap small"><StatusPill s={o.status} /><span className="muted">{o.customer}</span>{o.pro && <span>→ {o.pro}</span>}<span className="num">{fmt(o.final_price || o.offer_price)}</span>{Number(o.commission) > 0 && <span className="pill ok num">{fmt(o.commission)}</span>}<span className="muted num">{o.offers_n} {L('عروض', 'offers')}</span></div>
          </div>
        </Link>))}
    </div>
  );
}

function Topups() {
  const { L, lang, fail } = useApp(); const { d, load } = useLoad<any[]>('topups', {}); const [busy, setBusy] = useState<string | null>(null);
  const set = async (id: string, ok: boolean) => { setBusy(id); try { await A('topup_set', { id, ok }); load(); } catch (e) { fail(e); } finally { setBusy(null); } };
  return !d ? <Skel /> : d.length === 0 ? <Empty title={L('مفيش طلبات شحن', 'No top-ups')} /> : (
    <div className="col">{d.map((t) => (
      <div key={t.id} className="card col gap6">
        <div className="row between"><b>{t.name} <span className="muted small num" dir="ltr">{t.phone}</span></b><b className="num">{fmt(t.amount)}</b></div>
        <div className="row between small"><span className="muted">{ago(t.created_at, lang)}</span><span className={`pill ${t.status === 'pending' ? 'warn' : t.status === 'done' ? 'ok' : 'bad'}`}>{t.status}</span></div>
        {t.receipt && <a href={t.receipt} target="_blank" rel="noreferrer"><img src={t.receipt} alt="" style={{ borderRadius: 12, maxHeight: 220, objectFit: 'cover', width: '100%' }} /></a>}
        {t.status === 'pending' && <div className="row gap6"><button className="btn ok sm grow" disabled={!!busy} onClick={() => set(t.id, true)}>{L('اعتمد', 'Approve')}</button><button className="btn bad sm grow" disabled={!!busy} onClick={() => set(t.id, false)}>{L('ارفض', 'Reject')}</button></div>}
      </div>))}</div>);
}

function Disputes() {
  const { L, lang, fail } = useApp(); const { d, load } = useLoad<any[]>('disputes', {}); const [cur, setCur] = useState<any>(null); const [res, setRes] = useState(''); const [ref, setRef] = useState(false); const [busy, setBusy] = useState(false);
  return (<>
    {!d ? <Skel /> : d.length === 0 ? <Empty title={L('مفيش شكاوى', 'No reports')} /> : <div className="col">{d.map((x) => (
      <div key={x.id} className="card col gap6">
        <div className="row between"><Link href={`/order/${x.order_id}`} className="bold"><span className="num muted">#{x.code}</span> {x.title}</Link><span className={`pill ${x.status === 'open' ? 'warn' : 'ok'}`}>{x.status}</span></div>
        <span className="small muted">{x.by} · {ago(x.created_at, lang)}</span><p className="small" style={{ margin: 0 }} dir="auto">{x.reason}</p>
        {x.resolution && <p className="small" style={{ margin: 0 }} dir="auto"><b>{L('الحل', 'Resolution')}:</b> {x.resolution}</p>}
        {x.status === 'open' && <button className="btn sm" onClick={() => { setCur(x); setRes(''); setRef(false); }}>{L('اقفل الشكوى', 'Resolve')}</button>}
      </div>))}</div>}
    <Sheet open={!!cur} onClose={() => setCur(null)} title={L('حل الشكوى', 'Resolve report')}>
      <div className="col gap16"><textarea className="input" dir="auto" value={res} onChange={(e) => setRes(e.target.value)} placeholder={L('إيه اللي اتعمل', 'What was done')} />
        <label className="row between card flat" style={{ padding: 12 }}><span>{L('رجّع العمولة للحرفي', 'Refund commission to the pro')}</span><input type="checkbox" checked={ref} onChange={(e) => setRef(e.target.checked)} style={{ width: 22, height: 22 }} /></label>
        <button className="btn block" disabled={busy || res.trim().length < 3} onClick={async () => { setBusy(true); try { await A('dispute_resolve', { id: cur.id, resolution: res, refund_commission: ref }); setCur(null); load(); } catch (e) { fail(e); } finally { setBusy(false); } }}>{busy && <Spin />}{L('تأكيد', 'Confirm')}</button></div>
    </Sheet>
  </>);
}

function Users() {
  const { L, lang, fail } = useApp(); const { d, load } = useLoad<any[]>('users', {}); const [q, setQ] = useState('');
  const xs = (d || []).filter((u) => !q || u.name?.includes(q) || u.phone?.includes(q));
  return (<div className="col gap16">
    <input className="input" dir="auto" placeholder={L('بحث بالاسم أو الرقم', 'Search name or phone')} value={q} onChange={(e) => setQ(e.target.value)} />
    {!d ? <Skel /> : xs.map((u) => (
      <div key={u.id} className="card flat row" style={{ padding: 12 }}>
        <div className="grow"><b>{u.name}</b> <span className="pill">{u.role}</span><div className="small muted num">{u.phone} · {u.orders} {L('طلب', 'requests')} · {ago(u.created_at, lang)}</div></div>
        {u.role !== 'admin' && <button className={`btn sm ${u.blocked ? 'ok' : 'bad'}`} onClick={async () => { try { await A('block', { id: u.id, blocked: !u.blocked }); load(); } catch (e) { fail(e); } }}><Ban size={15} />{u.blocked ? L('فك الحظر', 'Unblock') : L('حظر', 'Block')}</button>}
      </div>))}
  </div>);
}

function Settings() {
  const { L, fail, toast } = useApp(); const s = useLoad<any>('settings', {}); const t = useLoad<any[]>('trades', {});
  const [edit, setEdit] = useState<any>({});
  const keys: [string, string][] = [['radius_km', L('نطاق البحث (كم)', 'Search radius (km)')], ['max_rounds', L('جولات المفاصلة', 'Haggling rounds')], ['visit_fee', L('رسوم الزيارة', 'Visit fee')], ['neg_limit', L('حد الرصيد بالسالب', 'Negative balance limit')], ['pay_instapay', 'InstaPay'], ['pay_vfcash', L('فودافون كاش', 'Vodafone Cash')], ['support_wa', L('واتساب الدعم', 'Support WhatsApp')]];
  const save = async (k: string) => { try { const v = edit[k]; const val = /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v; await A('setting_set', { key: k, value: val }); toast(L('اتحفظ', 'Saved')); s.load(); } catch (e) { fail(e); } };
  const saveTrade = async (x: any) => { try { await A('trade_set', x); toast(L('اتحفظ', 'Saved')); t.load(); } catch (e) { fail(e); } };
  return (<div className="col gap16">
    {!s.d ? <Skel /> : <div className="card col gap6">{keys.map(([k, lbl]) => (
      <div key={k} className="row gap6"><span className="small grow">{lbl}</span>
        <input className="input" dir="ltr" style={{ width: 170, height: 42 }} defaultValue={String(s.d[k] ?? '')} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
        <button className="btn sm" disabled={edit[k] == null} onClick={() => save(k)}>{L('حفظ', 'Save')}</button></div>))}</div>}
    <h3 className="h3">{L('الصنايع والعمولات', 'Trades and commission')}</h3>
    {!t.d ? <Skel /> : t.d.map((x) => (
      <div key={x.id} className="card flat row wrap gap6" style={{ padding: 10 }}>
        <TradeIcon name={x.icon} size={18} /><b className="grow small">{x.name_ar} / {x.name_en}</b>
        <label className="tiny muted">{L('أقل سعر', 'Min')}<input className="input num" style={{ width: 80, height: 38 }} defaultValue={x.min_price} onBlur={(e) => +e.target.value !== x.min_price && saveTrade({ ...x, min_price: +e.target.value })} /></label>
        <label className="tiny muted">{L('عمولة %', 'Comm. %')}<input className="input num" style={{ width: 64, height: 38 }} defaultValue={Math.round(x.commission * 100)} onBlur={(e) => +e.target.value / 100 !== +x.commission && saveTrade({ ...x, commission: +e.target.value / 100 })} /></label>
        <label className="tiny muted row gap4"><input type="checkbox" defaultChecked={x.active} onChange={(e) => saveTrade({ ...x, active: e.target.checked })} />{L('مفعّل', 'Active')}</label>
      </div>))}
  </div>);
}

function Live() {
  const { L } = useApp(); const { d, load } = useLoad<any>('live', {});
  useEffect(() => { const t = setInterval(load, 15000); return () => clearInterval(t); }, []); // eslint-disable-line
  if (!d) return <Skel h={300} n={1} />;
  return (<div className="col gap6">
    <div className="row gap6 small"><span className="pill" style={{ color: '#2F6BFF' }}>{d.pros.length} {L('حرفي متاح', 'pros online')}</span><span className="pill" style={{ color: 'var(--brand)' }}>{d.orders.length} {L('طلب شغال', 'active requests')}</span><button className="iconbtn" onClick={load} aria-label="refresh"><RefreshCw size={16} /></button></div>
    <MapView height={460} points={[...d.pros.map((p: any) => ({ lat: p.lat, lng: p.lng, kind: 'pro' as const, label: p.name })), ...d.orders.map((o: any) => ({ lat: o.lat, lng: o.lng, kind: 'job' as const, label: `#${o.code} ${o.status}` }))]} />
  </div>);
}

export default function Admin() {
  const ok = useNeedLogin(); const { L, me } = useApp(); const [tab, setTab] = useState('stats');
  if (!ok || !me) return <Loading />;
  if (me.role !== 'admin') return <main className="shell"><Top back="/" title="" /><Empty title={L('الصفحة دي للإدارة بس', 'Admins only')} /></main>;
  const tabs: [string, string][] = [['stats', L('نظرة عامة', 'Overview')], ['pros', L('الحرفيين', 'Pros')], ['orders', L('الطلبات', 'Requests')], ['topups', L('الشحن', 'Top-ups')], ['disputes', L('الشكاوى', 'Reports')], ['users', L('المستخدمين', 'Users')], ['live', L('الخريطة', 'Live map')], ['settings', L('الإعدادات', 'Settings')]];
  return (
    <main className="shell" style={{ maxWidth: 900 }}>
      <Top back="/me" title={L('الإدارة', 'Admin')} />
      <div className="adm-tabs">{tabs.map(([k, t]) => <button key={k} className={`pill ${tab === k ? 'dark' : ''}`} onClick={() => setTab(k)}>{t}</button>)}</div>
      <div className="mt16">
        {tab === 'stats' && <Stats />}{tab === 'pros' && <Pros />}{tab === 'orders' && <Orders />}{tab === 'topups' && <Topups />}
        {tab === 'disputes' && <Disputes />}{tab === 'users' && <Users />}{tab === 'live' && <Live />}{tab === 'settings' && <Settings />}
      </div>
    </main>
  );
}
