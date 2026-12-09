'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Header } from './Header';
import { Logo } from './Logo';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';
export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const { t } = useUI();
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get('next') || '/dashboard';
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    const s = sb();
    if (mode === 'signup') {
      const { data, error } = await s.auth.signUp({ email, password: pw, options: { data: { app: 'najm', full_name: name, phone } } });
      if (error) { setErr(error.message); setBusy(false); return; }
      if (!data.session) {
        const r = await s.auth.signInWithPassword({ email, password: pw });
        if (r.error) { setErr(t('تم إنشاء الحساب، فعّله من إيميلك ثم سجّل دخول.', 'Account created. Confirm your email, then log in.')); setBusy(false); return; }
      }
      await s.rpc('najm_ensure_profile', { p_name: name || null, p_phone: phone || null });
    } else {
      const { error } = await s.auth.signInWithPassword({ email, password: pw });
      if (error) { setErr(t('الإيميل أو كلمة السر غلط', 'Wrong email or password')); setBusy(false); return; }
      await s.rpc('najm_ensure_profile', { p_name: null, p_phone: null });
    }
    router.replace(next); router.refresh();
  }
  return (
    <>
      <Header minimal />
      <div className="auth">
        <form className="card" onSubmit={submit}>
          <Logo size={34} />
          <h1 style={{ fontSize: 26 }}>{mode === 'signup' ? t('افتح حسابك ببلاش', 'Create your free account') : t('أهلاً من جديد', 'Welcome back')}</h1>
          <p className="muted">{mode === 'signup' ? t('1,000 كريدت هدية لتبني أول موقع.', '1,000 free credits to build your first site.') : t('سجّل دخول وكمّل مشاريعك.', 'Log in to continue your projects.')}</p>
          {mode === 'signup' && (<>
            <label className="field">{t('الاسم', 'Name')}<input className="input" value={name} onChange={(e) => setName(e.target.value)} required /></label>
            <label className="field">{t('رقم الواتساب', 'WhatsApp number')}<input className="input" dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} required /></label>
          </>)}
          <label className="field">{t('الإيميل', 'Email')}<input className="input" dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label className="field">{t('كلمة السر', 'Password')}<input className="input" dir="ltr" type="password" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
          {err && <div className="err">{err}</div>}
          <button className="btn btn-mint" disabled={busy}>{busy ? '…' : mode === 'signup' ? t('افتح الحساب', 'Create account') : t('دخول', 'Log in')}</button>
          <p className="muted" style={{ fontSize: 14 }}>
            {mode === 'signup' ? <>{t('عندك حساب؟', 'Have an account?')} <Link href={'/login?next=' + encodeURIComponent(next)} style={{ color: 'var(--mint)' }}>{t('دخول', 'Log in')}</Link></>
              : <>{t('جديد على نجم؟', 'New to Najm?')} <Link href={'/signup?next=' + encodeURIComponent(next)} style={{ color: 'var(--mint)' }}>{t('افتح حساب', 'Sign up')}</Link></>}
          </p>
        </form>
      </div>
    </>
  );
}
