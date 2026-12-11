'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Client = { name: string; plan: string; joined: string; earned: number };
type Ag = { name: string; logo: string | null; status: 'pending' | 'approved' | 'rejected'; note: string | null; rate: number | null; clients: Client[] };
const egp = (n: number) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** Agencies: apply with a name and logo; once approved, the invite link brings clients whose payments earn the agency rate. */
export function AgencyBox() {
  const { t } = useUI();
  const [a, setA] = useState<Ag | null | undefined>(undefined); const [off, setOff] = useState(false);
  const [name, setName] = useState(''); const [logo, setLogo] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function load() {
    const { data, error } = await sb().rpc('najm_my_agency');
    if (error) { setOff(true); return; }
    const g = data as Ag | null; setA(g); if (g) { setName(g.name); setLogo(g.logo || ''); }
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
    </div>
  );
}
