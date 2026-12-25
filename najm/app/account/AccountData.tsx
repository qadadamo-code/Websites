'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Trash2 } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

/** Your data: download a full copy of the account, or close the account for good. */
export function AccountData({ email }: { email: string }) {
  const { t } = useUI(); const router = useRouter();
  const [ask, setAsk] = useState(false); const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  async function download() {
    setBusy('x'); setErr('');
    const r = await fetch('/api/account', { cache: 'no-store' }).catch(() => null);
    setBusy('');
    if (!r || !r.ok) { setErr(r?.status === 429 ? t('طلبت نسخاً كثيرة خلال ساعة. حاول لاحقاً.', 'Too many copies this hour. Try later.') : t('تعذّر تجهيز النسخة. حاول مرة أخرى.', 'Could not prepare the copy. Try again.')); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = `najm-account-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  }
  async function close() {
    setBusy('d'); setErr('');
    const r = await fetch('/api/account', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'delete', email: typed }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy('');
    if (!r || !r.ok) {
      setErr(j.error === 'CONFIRM' ? t('اكتب بريدك الإلكتروني كما هو لتأكيد الإغلاق.', 'Type your email exactly to confirm.')
        : j.error === 'PLAN_ACTIVE' ? t('لديك باقة مدفوعة فعّالة. ألغِ الاشتراك من صفحة الاشتراك أولاً، ثم أغلق الحساب بعد انتهائها.', 'You have an active paid plan. Cancel it on the billing page first, then close the account after it ends.')
        : j.error === 'ADMIN' ? t('لا يُغلق حساب مدير من هنا.', 'An admin account cannot be closed here.')
        : t('تعذّر إغلاق الحساب الآن. راسل الدعم وسنغلقه لك.', 'Could not close the account now. Contact support and we will do it.'));
      return;
    }
    await sb().auth.signOut().catch(() => {});
    router.replace('/?closed=1');
  }
  return (
    <div className="acc-data">
      <h3 style={{ marginTop: 28 }}>{t('بياناتك في نجم', 'Your data in Najm')}</h3>
      <p className="muted">{t('نزّل نسخة كاملة من حسابك: بياناتك، مشاريعك بصفحاتها وملفاتها، جداول البيانات، المحادثات، الطلبات وسجل النجوم.', 'Download a full copy of your account: your details, projects with their pages and files, data tables, chats, orders and star history.')}</p>
      <button className="btn btn-ghost" onClick={download} disabled={!!busy}><Download size={15} />{busy === 'x' ? t('جارٍ التجهيز…', 'Preparing…') : t('نزّل نسخة من بياناتي', 'Download my data')}</button>
      <div className="acc-del">
        {!ask ? <button className="btn btn-ghost acc-del-btn" onClick={() => setAsk(true)}><Trash2 size={15} />{t('إغلاق الحساب نهائياً', 'Close my account for good')}</button> : (
          <>
            <p><b>{t('سيُحذف حسابك وكل مشاريعه ومواقعه المنشورة وبياناته وملفاته، ولا يمكن استرجاعها بعد ذلك.', 'Your account and all its projects, live sites, data and files are deleted, and cannot be brought back.')}</b> {t('نزّل نسخة من بياناتك أولاً إن أردت الاحتفاظ بها.', 'Download your data first if you want to keep it.')}</p>
            <label>{t('للتأكيد اكتب بريدك الإلكتروني:', 'To confirm, type your email:')} <span dir="ltr" className="muted">{email}</span>
              <input className="input" dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-ghost acc-del-btn" onClick={close} disabled={!!busy || typed.trim().toLowerCase() !== email.toLowerCase()}>{busy === 'd' ? t('جارٍ الإغلاق…', 'Closing…') : t('أغلق حسابي نهائياً', 'Close my account')}</button>
              <button className="btn btn-ghost" onClick={() => { setAsk(false); setTyped(''); }}>{t('إلغاء', 'Cancel')}</button>
            </div>
          </>
        )}
      </div>
      {err && <div className="err">{err}</div>}
    </div>
  );
}
