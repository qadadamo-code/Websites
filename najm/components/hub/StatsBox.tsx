'use client';
import { useEffect, useMemo, useState } from 'react';
import { Download, ArrowUp, ArrowDown } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { toXlsx, downloadBlob } from '@/lib/xlsx';

// Site analytics for a chosen period, each number beside the period before it (7 days vs the 7 before, and so on).
// Days are Cairo days, counted in the database, so long periods stay exact. The daily table downloads as Excel.
type Row = { day: string; type: string; n: number; total: number };
type Daily = { days: number; rows: Row[]; refs: { host: string; n: number }[]; mobile: number; sized: number };
const cairoDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
const ACTS: [string, string, string][] = [['order', 'طلبات', 'Orders'], ['booking', 'حجوزات', 'Bookings'], ['contact', 'رسائل', 'Messages'], ['whatsapp', 'ضغطات واتساب', 'WhatsApp clicks'], ['review', 'تقييمات', 'Reviews']];

export function StatsBox({ projectId, published }: { projectId: string; published: boolean }) {
  const { t, lang, day } = useUI();
  const [days, setDays] = useState(30);
  const [d, setD] = useState<Daily | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    setD(null); setErr(false);
    sb().rpc('najm_project_daily', { p_project: projectId, p_days: days }).then(({ data, error }) => { if (error) setErr(true); else setD(data as Daily); });
  }, [projectId, days]);

  const v = useMemo(() => {
    if (!d) return null;
    const today = new Date();
    const list = (offset: number) => Array.from({ length: days }, (_, i) => cairoDay(new Date(today.getTime() - (offset + days - 1 - i) * 86400000)));
    const cur = list(0), prev = list(days);
    const sum = (set: Set<string>, type: string, f: 'n' | 'total' = 'n') => d.rows.filter((r) => r.type === type && set.has(r.day)).reduce((a, r) => a + Number(r[f] || 0), 0);
    const c = new Set(cur), p = new Set(prev);
    const pack = (s: Set<string>) => {
      const visits = sum(s, 'visit'), acts = sum(s, 'order') + sum(s, 'booking') + sum(s, 'contact') + sum(s, 'whatsapp');
      return { visits, ob: sum(s, 'order') + sum(s, 'booking'), sales: sum(s, 'order', 'total'), conv: visits ? Math.round((acts / visits) * 100) : 0, by: Object.fromEntries(ACTS.map(([k]) => [k, sum(s, k)])) as Record<string, number> };
    };
    const byDay = cur.map((x) => ({ day: x, visits: d.rows.filter((r) => r.day === x && r.type === 'visit').reduce((a, r) => a + Number(r.n), 0) }));
    return { cur, now: pack(c), before: pack(p), byDay };
  }, [d, days]);

  if (err) return <div className="card empty"><p className="muted">{t('تعذّر تحميل الإحصاءات الآن.', 'Could not load the stats right now.')}</p></div>;
  if (!d || !v) return <div className="card empty"><p className="muted">{t('جارٍ تحميل الإحصاءات…', 'Loading stats…')}</p></div>;

  const delta = (a: number, b: number) => {
    if (!b) return a ? <small className="st-up"><ArrowUp size={12} />{t('جديد', 'new')}</small> : null;
    const pct = Math.round(((a - b) / b) * 100);
    if (!pct) return <small className="muted">±0%</small>;
    return <small className={pct > 0 ? 'st-up' : 'st-down'} dir="ltr">{pct > 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{Math.abs(pct)}%</small>;
  };
  const max = Math.max(1, ...v.byDay.map((x) => x.visits));
  const label = (s: string) => day(s + 'T12:00:00');
  const n = (x: number) => x.toLocaleString('en-US');

  function exportXlsx() {
    const head = lang === 'ar' ? ['اليوم', 'الزيارات', 'طلبات', 'حجوزات', 'رسائل', 'واتساب', 'تقييمات', 'المبيعات'] : ['Day', 'Visits', 'Orders', 'Bookings', 'Messages', 'WhatsApp', 'Reviews', 'Sales'];
    const get = (x: string, type: string, f: 'n' | 'total' = 'n') => d!.rows.filter((r) => r.day === x && r.type === type).reduce((a, r) => a + Number(r[f] || 0), 0);
    const rows = v!.cur.map((x) => [x, get(x, 'visit'), get(x, 'order'), get(x, 'booking'), get(x, 'contact'), get(x, 'whatsapp'), get(x, 'review'), get(x, 'order', 'total')]);
    const tot = [lang === 'ar' ? 'المجموع' : 'Total', ...[1, 2, 3, 4, 5, 6, 7].map((k) => rows.reduce((a, r) => a + Number(r[k]), 0))];
    const prev = [lang === 'ar' ? `الفترة السابقة (${days} يوماً)` : `Previous ${days} days`, v!.before.visits, v!.before.by.order, v!.before.by.booking, v!.before.by.contact, v!.before.by.whatsapp, v!.before.by.review, v!.before.sales];
    downloadBlob(toXlsx([head, ...rows, tot, prev], { sheet: lang === 'ar' ? 'التحليلات' : 'Analytics', rtl: lang === 'ar' }), `analytics-${days}d-${v!.cur[v!.cur.length - 1]}.xlsx`);
  }

  return (
    <div className="sv">
      <div className="st-bar">
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t('الفترة', 'Period')}>
          {[7, 30, 90].map((x) => <option key={x} value={x}>{t(`آخر ${x} يوماً`, `Last ${x} days`)}</option>)}
        </select>
        <span className="muted sm">{t(`مقارنة بالـ ${days} يوماً التي قبلها`, `Compared with the ${days} days before`)}</span>
        <button className="btn btn-ghost sm" onClick={exportXlsx}><Download size={14} />Excel</button>
      </div>
      <div className="stat s4">
        <div className="card"><span className="muted">{t('الزيارات', 'Visits')}</span><b>{n(v.now.visits)}</b>{delta(v.now.visits, v.before.visits)}</div>
        <div className="card"><span className="muted">{t('طلبات وحجوزات', 'Orders & bookings')}</span><b>{n(v.now.ob)}</b>{delta(v.now.ob, v.before.ob)}</div>
        <div className="card"><span className="muted">{t('مبيعات', 'Sales')}</span><b>{n(v.now.sales)} <small className="muted" style={{ fontSize: 14 }}>{t('جنيه', 'EGP')}</small></b>{delta(v.now.sales, v.before.sales)}</div>
        <div className="card"><span className="muted">{t('نسبة التفاعل', 'Engagement rate')}</span><b>{v.now.conv}%</b>{v.before.visits ? <small className="muted">{t('قبلها ', 'Before ')}{v.before.conv}%</small> : null}</div>
      </div>
      <div className="card">
        <div className="sv-h"><b>{t('الزيارات اليومية', 'Daily visits')}</b><span className="muted">{label(v.cur[0])} – {label(v.cur[v.cur.length - 1])}</span></div>
        <div className="sv-bars" dir="ltr">{v.byDay.map((x) => <i key={x.day} title={`${label(x.day)}: ${x.visits}`} style={{ height: Math.max(3, (x.visits / max) * 100) + '%' }} className={x.visits ? '' : 'z'} />)}</div>
        {!published && <p className="muted" style={{ marginTop: 10 }}>{t('الموقع غير منشور بعد، فلا زيارات تُسجَّل.', 'The site is not published yet, so no visits are recorded.')}</p>}
      </div>
      <div className="sv-2">
        <div className="card"><div className="sv-h"><b>{t('من أين يأتي الزوار', 'Where visitors come from')}</b></div>
          {d.refs.length === 0 ? <p className="muted">{t('لا توجد زيارات بعد.', 'No visits yet.')}</p> : d.refs.map((r) => <div key={r.host || '-'} className="sv-row"><span dir="auto">{r.host || t('مباشر', 'Direct')}</span><b>{n(r.n)}</b></div>)}</div>
        <div className="card"><div className="sv-h"><b>{t('ماذا فعل الزوار', 'What visitors did')}</b></div>
          {ACTS.map(([k, ar, en]) => <div key={k} className="sv-row"><span>{t(ar, en)}</span><b>{n(v.now.by[k])} {delta(v.now.by[k], v.before.by[k])}</b></div>)}
          {d.sized > 0 && <p className="muted" style={{ marginTop: 12 }}>{t(`${Math.round((d.mobile / d.sized) * 100)}% من الزيارات من الجوال`, `${Math.round((d.mobile / d.sized) * 100)}% of visits are on mobile`)}</p>}</div>
      </div>
    </div>
  );
}
