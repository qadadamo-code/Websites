'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import '@/components/hub/hub.css';
import { memberHome, memberAccess, type Perm } from '@/lib/memberHome';
import { MemberNav } from '@/components/hub/MemberNav';

type Ev = { id: number; type: string; data: Record<string, unknown>; total: number | null; status: string; created_at: string };
const TYPE_AR: Record<string, string> = { order: 'طلب', booking: 'حجز', review: 'تقييم', contact: 'رسالة', whatsapp: 'واتساب' };
const phoneOf = (d: Record<string, unknown>) => { const v = (d.phone || d.mobile || d.tel || '') as string; const m = String(v || d.message || '').match(/01[0-9]{9}/); return m ? '2' + m[0] : ''; };

/** Orders and bookings for a member invited with the "orders" role (the owner sees the same in the full hub). */
export default function MemberOrders() {
  const { t, day } = useUI(); const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState('');
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [filter, setFilter] = useState('all');
  const [err, setErr] = useState('');
  const [acc, setAcc] = useState<{ role: string | null; perms: Perm[] }>({ role: null, perms: [] });
  const load = useCallback(async () => {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/p/' + id + '/orders'); return; }
    const { data: proj } = await s.from('najm_projects').select('id,name,owner').eq('id', id).maybeSingle();
    if (!proj) { router.replace('/dashboard'); return; }
    if (proj.owner === u.user.id) { router.replace('/p/' + id); return; }
    const ma = await memberAccess(s, id);
    if (!ma.perms.includes('orders')) { router.replace(memberHome(id, ma.role, ma.perms)); return; }
    setAcc(ma);
    setName(proj.name);
    const { data: ev } = await s.from('najm_events').select('id,type,data,total,status,created_at').eq('project_id', id).neq('type', 'visit').order('id', { ascending: false }).limit(500);
    setEvents((ev as Ev[]) || []);
  }, [id, router]);
  useEffect(() => { load(); }, [load]);
  async function setStatus(e: Ev, status: string) {
    setErr('');
    const { error } = await sb().rpc('najm_member_event_status', { p_event: e.id, p_status: status });
    if (error) { setErr(t('تعذّر تحديث الحالة.', 'Could not update the status.')); return; }
    setEvents((x) => (x || []).map((y) => (y.id === e.id ? { ...y, status } : y)));
  }
  async function markPaid(e: Ev, paid: boolean) {
    setErr('');
    const { error } = await sb().rpc('najm_event_mark_paid', { p_event: e.id, p_paid: paid, p_method: paid ? 'cash' : null });
    if (error) { setErr(t('تعذّر تحديث حالة الدفع.', 'Could not update the payment.')); return; }
    setEvents((x) => (x || []).map((y) => (y.id === e.id ? { ...y, data: { ...(y.data || {}), paid } } : y)));
  }
  const shown = (events || []).filter((e) => filter === 'all' || e.type === filter);
  return (
    <>
      <Header minimal />
      <main className="wrap hub ord-wrap">
        <div className="dash-head"><div><span className="eyebrow">{t('الطلبات والحجوزات', 'Orders and bookings')}</span><h1>{name || '…'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{acc.role === 'custom' ? t('لديك في هذا المشروع صلاحيات محددة اختارها صاحبه. تنتقل بين صفحاتك من الأزرار أدناه.', 'You have specific permissions in this project, chosen by its owner. Move between your pages with the buttons below.') : t('دورك في هذا المشروع: متابعة الطلبات والحجوزات. لا يمكنك تعديل الموقع أو إعداداته.', 'Your role in this project: following orders and bookings. You cannot edit the site or its settings.')}</p></div>
          <Link className="btn btn-ghost" href="/dashboard">{t('مشاريعي', 'My projects')}</Link></div>
        <MemberNav id={id} role={acc.role} perms={acc.perms} here="orders" />
        {err && <div className="err" style={{ margin: '10px 0' }}>{err}</div>}
        <div className="card">
          <div className="kinds" style={{ marginBottom: 16 }}>{['all', 'order', 'booking', 'contact', 'whatsapp', 'review'].map((k) => <button key={k} className={'kind' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{k === 'all' ? t('الكل', 'All') : t(TYPE_AR[k], k)}</button>)}</div>
          {events === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p> : shown.length === 0 ? <p className="muted">{t('لا يوجد شيء بعد.', 'Nothing yet.')}</p> : (
            <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('النوع', 'Type')}</th><th>{t('التفاصيل', 'Details')}</th><th>{t('المبلغ', 'Total')}</th><th>{t('الوقت', 'Time')}</th><th>{t('الحالة', 'Status')}</th></tr></thead>
              <tbody>{shown.map((e) => {
                const d = e.data || {}; const ph = phoneOf(d);
                return (<tr key={e.id}><td><span className={'badge' + (e.type === 'order' ? ' live' : '')}>{t(TYPE_AR[e.type] || e.type, e.type)}</span>{d.paid === true && <span className="badge live" style={{ marginInlineStart: 4 }}>{t('مدفوع', 'Paid')}</span>}</td>
                  <td style={{ maxWidth: 420, whiteSpace: 'pre-wrap', fontSize: 13 }}>{d.message ? String(d.message) : Object.entries(d).filter(([k]) => k !== 'auto').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n')}</td>
                  <td>{e.total ? Number(e.total).toLocaleString('en-US') : '–'}</td><td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{day(e.created_at, true)}</td>
                  <td><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {e.status !== 'done' ? <button className="btn btn-ghost sm" onClick={() => setStatus(e, 'done')}>{t('تم', 'Done')}</button> : <button className="btn btn-ghost sm" onClick={() => setStatus(e, 'new')}>{t('أعده جديداً', 'Mark new')}</button>}
                    {e.type === 'order' && d.test !== true && (d.paid === true ? (d.verified !== true && <button className="btn btn-ghost sm" onClick={() => markPaid(e, false)}>{t('لم يُدفع', 'Unpaid')}</button>) : <button className="btn btn-ghost sm" onClick={() => markPaid(e, true)}>{t('دُفع', 'Paid')}</button>)}
                    {ph && <a className="btn btn-ghost sm" target="_blank" rel="noopener" href={`https://wa.me/${ph}?text=${encodeURIComponent(e.type === 'booking' ? 'مرحباً، نؤكد حجزك لدينا. بانتظارك.' : 'مرحباً، استلمنا طلبك ونعمل على تجهيزه.')}`}>{t('رد', 'Reply')}</a>}
                  </div></td></tr>);
              })}</tbody></table></div>)}
        </div>
      </main>
    </>
  );
}
