'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Acc = { name: string; logo: string | null; scope: 'none' | 'report' | 'manage'; can_manage: boolean };

/** For a client of an approved agency: choose what the agency may see or do in this account. */
export function AgencyAccess() {
  const { t } = useUI();
  const [a, setA] = useState<Acc | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function load() { const { data, error } = await sb().rpc('najm_agency_access_get'); if (!error) setA((data as Acc) || null); }
  useEffect(() => { load(); }, []);
  if (!a) return null;
  async function set(scope: Acc['scope']) {
    if (!a || scope === a.scope) return;
    if (scope === 'manage' && !window.confirm(t(`ستُضاف وكالة «${a.name}» محرراً في كل مشاريعك الحالية والجديدة، وتستطيع تعديلها ونشر التعديلات. يمكنك سحب هذه الصلاحية في أي وقت. هل تتابع؟`, `"${a.name}" will be added as an editor on all your current and future projects and can edit and publish them. You can withdraw this at any time. Continue?`))) return;
    setBusy(true); setMsg(null);
    const { error } = await sb().rpc('najm_agency_access_set', { p_scope: scope });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: /PLAN_REQUIRED/.test(error.message) ? t('منح صلاحية التعديل يحتاج باقة مدفوعة.', 'Granting edit access needs a paid plan.') : t('تعذّر الحفظ.', 'Could not save.') });
    setMsg({ ok: true, text: t('حُفظ، وأُبلغت الوكالة.', 'Saved, and the agency was notified.') }); load();
  }
  const opts: { v: Acc['scope']; ar: string; en: string; dAr: string; dEn: string }[] = [
    { v: 'none', ar: 'لا شيء', en: 'Nothing', dAr: 'ترى الوكالة اسمك وباقتك وتاريخ انضمامك فقط.', dEn: 'The agency sees only your name, plan and join date.' },
    { v: 'report', ar: 'تقرير الاستخدام', en: 'Usage report', dAr: 'عدد مشاريعك والمنشور منها، ورصيد النجوم وما صُرف في آخر 30 يوماً، وآخر نشاط. بلا محتوى مشاريعك.', dEn: 'Your project and published counts, star balance and 30-day spend, and last activity. None of your project content.' },
    { v: 'manage', ar: 'التقرير وتعديل المشاريع', en: 'Report and edit projects', dAr: 'التقرير، وتُضاف الوكالة محرراً في كل مشاريعك لتبنيها وتعدّلها نيابة عنك.', dEn: 'The report, and the agency is added as an editor on all your projects to build and edit them for you.' },
  ];
  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {a.logo && /^https:\/\//.test(a.logo) ? <img src={a.logo} alt="" style={{ height: 24, maxWidth: 90, objectFit: 'contain' }} /> : null}
        <span dir="auto">{t('صلاحيات وكالتك', 'Your agency access')}: {a.name}</span>
      </h3>
      <p className="muted">{t('سجّلت عبر رابط هذه الوكالة. اختر ما تستطيع رؤيته أو فعله في حسابك، ويمكنك تغييره في أي وقت.', 'You signed up through this agency. Choose what it can see or do in your account; you can change this at any time.')}</p>
      <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
        {opts.map((o) => {
          const locked = o.v === 'manage' && !a.can_manage && a.scope !== 'manage';
          return (
            <label key={o.v} className="card" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 12, cursor: locked ? 'not-allowed' : 'pointer', opacity: locked ? 0.6 : 1, borderColor: a.scope === o.v ? 'var(--ink, #111)' : undefined }}>
              <input type="radio" name="agency-scope" checked={a.scope === o.v} disabled={busy || locked} onChange={() => set(o.v)} style={{ marginTop: 4 }} />
              <span><b>{t(o.ar, o.en)}</b><br /><span className="muted" style={{ fontSize: 13 }}>{t(o.dAr, o.dEn)}{locked ? ' ' + t('(يحتاج باقة مدفوعة)', '(needs a paid plan)') : ''}</span></span>
            </label>
          );
        })}
      </div>
      {msg && <div className={msg.ok ? 'ok' : 'err'} style={{ marginTop: 8 }}>{msg.text}</div>}
    </div>
  );
}
