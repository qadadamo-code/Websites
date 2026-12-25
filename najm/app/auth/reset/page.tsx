'use client';
import { weakPassword, weakPasswordText } from '@/lib/password';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUI } from '@/components/providers';
import { Logo } from '@/components/Logo';
import { sb } from '@/lib/supabase/client';

export default function ResetPassword() {
  const { t } = useUI(); const router = useRouter();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    const weak = weakPassword(pw); if (weak) return setErr(weakPasswordText(weak, t));
    if (pw !== pw2) return setErr(t('كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
    setBusy(true);
    const { error } = await sb().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(t('انتهت صلاحية الرابط. اطلب رابطاً جديداً من صفحة الدخول.', 'The link expired. Request a new one from the login page.'));
    router.replace('/dashboard');
  };
  return (
    <div className="auth">
      <form className="card au-form" onSubmit={submit} style={{ margin: 0 }}>
        <Logo size={30} />
        <h1>{t('كلمة مرور جديدة', 'New password')}</h1>
        <label className="field">{t('كلمة المرور الجديدة', 'New password')}<input className="input" dir="ltr" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
        <label className="field">{t('أعد كتابتها', 'Repeat it')}<input className="input" dir="ltr" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></label>
        {err && <div className="au-err">{err}</div>}
        <button className="btn btn-mint au-go" disabled={busy}>{busy ? <span className="spin" /> : t('حفظ ودخول', 'Save and continue')}</button>
      </form>
    </div>
  );
}
