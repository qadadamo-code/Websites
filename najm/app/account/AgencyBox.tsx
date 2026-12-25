'use client';
import { Fragment, useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import Link from 'next/link';
import { sb } from '@/lib/supabase/client';

type Client = { name: string; plan: string; joined: string; earned: number };
type Ag = { name: string; logo: string | null; status: 'pending' | 'approved' | 'rejected'; note: string | null; rate: number | null; clients: Client[] };
type Rep = { name: string; company: string | null; plan: string; scope: 'report' | 'manage'; granted_at: string; last_seen: string | null; stars: number; spent_30d: number; projects: number; published: number; list: { id: string; name: string; published: boolean; updated_at: string }[] | null };
const egp = (n: number) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Agencies: apply with a name and logo; once approved, the invite link brings clients whose payments earn the agency rate. */
export function AgencyBox() {
  const { t, day } = useUI();
  const [rep, setRep] = useState<Rep[]>([]); const [open, setOpen] = useState<number | null>(null);
  const [a, setA] = useState<Ag | null | undefined>(undefined); const [off, setOff] = useState(false);
  const [name, setName] = useState(''); const [logo, setLogo] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function load() {
    const { data, error } = await sb().rpc('najm_my_agency');
    if (error) { setOff(true); return; }
    const g = data as Ag | null; setA(g); if (g) { setName(g.name); setLogo(g.logo || ''); }
    if (g?.status === 'approved') { const r = await sb().rpc('najm_agency_clients'); if (!r.error) setRep((r.data as Rep[]) || []); }
  }
  useEffect(() => { load(); }, []);
  if (off || a === undefined) return null;
  async function apply() {
    setBusy(true); setMsg(null);
    const { error } = await sb().rpc('najm_agency_apply', { p_name: name, p_logo: logo.trim() || null });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: /LOGO/.test(error.message) ? t('رابط الشعار يجب أن يبدأ بـ https://', 'The logo link must start with https://') : /NAME/.test(error.message) ? t('اكتب اسم الوكالة.', 'Enter the agency name.') : t('تعذّر الإرسال.', 'Could not send.') });
    setMsg({ ok: true, text: a?.status === 'approved' ? t('حُفظت بيانات الوكالة.', 'Agency details saved.') : t('أُرسل الطلب، وسيصلك إشعار بعد المراجعة.', 'Sent. You will be notified after review.') }); load();
  }
  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h3>{t('برنامج الوكالات', 'Agency program')}</h3>
      <p className="muted">{t('للوكالات التي تبني مواقع وأنظمة لعملائها على نجم: عمولة أعلى من دعوات الأفراد على كل ما يدفعه عملاؤك، وقائمة بعملائك، ويظهر اسم وكالتك وشعارها لعملائك بجانب نجم بعبارة «بإدارة».', 'For agencies building sites and systems for clients on Najm: a higher commission than personal referrals on everything your clients pay, a client list, and your name and logo shown to your clients next to Najm as "managed by".')}</p>
      {a?.status === 'approved' && <div className="ok">{t(`وكالتك معتمدة. عمولتك ${Math.round((a.rate || 0) * 100)}% من مدفوعات العملاء الذين يسجّلون برابط دعوتك أعلاه.`, `Your agency is approved. You earn ${Math.round((a.rate || 0) * 100)}% of payments from clients who sign up with your invite link above.`)}</div>}
      {a?.status === 'pending' && <div className="ok">{t('طلبك قيد المراجعة.', 'Your application is in review.')}</div>}
      {a?.status === 'rejected' && <div className="err">{t('لم تتم الموافقة على الطلب.', 'The application was not approved.')}{a.note ? ' ' + a.note : ''}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        <input className="input" dir="auto" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('اسم الوكالة', 'Agency name')} style={{ flex: 1, minWidth: 180 }} />
        <input className="input" dir="ltr" maxLength={600} value={logo} onChange={(e) => setLogo(e.target.value)} placeholder={t('رابط الشعار https://… (اختياري)', 'Logo link https://… (optional)')} style={{ flex: 1, minWidth: 220 }} />
        <button className="btn btn-dark" disabled={busy || name.trim().length < 2} onClick={apply}>{a ? t('احفظ', 'Save') : t('قدّم الطلب', 'Apply')}</button>
      </div>
      {msg && <div className={msg.ok ? 'ok' : 'err'} style={{ marginTop: 8 }}>{msg.text}</div>}
      {a?.status === 'approved' && (
        a.clients.length ? <div style={{ overflowX: 'auto', marginTop: 12 }}><table className="table"><thead><tr><th>{t('العميل', 'Client')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('انضم', 'Joined')}</th><th>{t('عمولتك', 'Your commission')}</th></tr></thead>
          <tbody>{a.clients.map((c, i) => <tr key={i}><td dir="auto">{c.name}</td><td>{c.plan}</td><td>{String(c.joined).slice(0, 10)}</td><td>{egp(c.earned)}</td></tr>)}</tbody></table></div>
          : <p className="muted" style={{ marginTop: 10 }}>{t('لا عملاء بعد. شارك رابط دعوتك مع عملائك ليسجّلوا من خلاله.', 'No clients yet. Share your invite link with your clients so they sign up through it.')}</p>)}
      {a?.status === 'approved' && (
        <div style={{ marginTop: 16 }}>
          <h4>{t('بوابة العملاء', 'Client portal')}</h4>
          <p className="muted" style={{ fontSize: 13 }}>{t('يظهر هنا من منحك من عملائك الاطلاع على استخدامه أو تعديل مشاريعه، من تبويب «الفريق» في حسابه. لا ترى محتوى أي مشروع إلا إذا منحك العميل صلاحية التعديل.', 'Clients who give you access from the Team tab of their account appear here. You see a project\'s content only when the client grants edit access.')}</p>
          {rep.length ? <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('العميل', 'Client')}</th><th>{t('الصلاحية', 'Access')}</th><th>{t('المشاريع', 'Projects')}</th><th>{t('منشورة', 'Published')}</th><th>{t('رصيد النجوم', 'Stars')}</th><th>{t('صُرف خلال 30 يوماً', '30-day spend')}</th><th>{t('آخر نشاط', 'Last active')}</th></tr></thead>
            <tbody>{rep.map((c, i) => <Fragment key={i}>
              <tr><td dir="auto">{c.name}{c.company ? <span className="muted"> · {c.company}</span> : null}</td>
                <td>{c.scope === 'manage' ? <button className="btn btn-ghost" style={{ padding: '2px 8px' }} onClick={() => setOpen(open === i ? null : i)}>{t('تعديل المشاريع', 'Edit projects')}</button> : t('تقرير', 'Report')}</td>
                <td>{c.projects}</td><td>{c.published}</td><td>{Number(c.stars || 0).toLocaleString('en-US')}</td><td>{Number(c.spent_30d || 0).toLocaleString('en-US')}</td><td>{c.last_seen ? day(c.last_seen) : '—'}</td></tr>
              {open === i && c.list ? <tr><td colSpan={7}>{c.list.length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{c.list.map((p) => <Link key={p.id} className="btn btn-ghost" style={{ padding: '4px 10px' }} href={`/p/${p.id}`} dir="auto">{p.name}{p.published ? ' ●' : ''}</Link>)}</div> : <span className="muted">{t('لا مشاريع بعد.', 'No projects yet.')}</span>}</td></tr> : null}
            </Fragment>)}</tbody></table></div>
            : <p className="muted">{t('لم يمنحك أي عميل صلاحية بعد.', 'No client has given you access yet.')}</p>}
        </div>
      )}
    </div>
  );
}
