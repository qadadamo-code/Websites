'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Logo, Star } from './Logo';
import { Toggles } from './Header';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';

type Mode = 'login' | 'signup' | 'forgot' | 'magic';
type Last = { email: string; name?: string; avatar?: string | null };

const G = () => (<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>);
const FP = () => (<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 11v3M8.5 8.5A5 5 0 0117 12v1.5M7 12a5 5 0 001 3M12 3a9 9 0 019 9v1M3 12a9 9 0 013-6.7M9.5 21a12 12 0 01-1.6-4.2M14.5 20.5c.6-1.6 1-3.5 1-5.5v-1a3.5 3.5 0 00-7 0v1" /></svg>);
const Eye = ({ off }: { off?: boolean }) => (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">{off ? <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.7 9.7 0 0112 5c6 0 9.5 7 9.5 7a17 17 0 01-3.1 3.9M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 19 12 19c1.6 0 3-.4 4.3-1" /> : <><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></>}</svg>);

function strength(pw: string) {
  let s = 0; if (pw.length >= 8) s++; if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) s++;
  return s;
}

export function AuthForm({ mode: initial }: { mode: 'login' | 'signup' }) {
  const { t } = useUI(); const router = useRouter(); const sp = useSearchParams();
  const next = sp.get('next') || '/dashboard';
  const [mode, setMode] = useState<Mode>(initial);
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true); const [terms, setTerms] = useState(true);
  const [err, setErr] = useState(sp.get('error') === 'link' ? 'LINK' : ''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState<'' | 'pw' | 'g' | 'pk' | 'mail'>('');
  const [last, setLast] = useState<Last | null>(null); const [passkeyOk, setPasskeyOk] = useState(false);

  useEffect(() => {
    try { const l = JSON.parse(localStorage.getItem('najm-last') || 'null'); if (l?.email) { setLast(l); if (initial === 'login') setEmail(l.email); } } catch { /* none */ }
    setPasskeyOk(typeof window !== 'undefined' && !!window.PublicKeyCredential);
    sb().auth.getUser().then(({ data }) => { if (data.user) router.replace(next); });
  }, []); // eslint-disable-line
  useEffect(() => { setErr(''); setOk(''); }, [mode]);

  async function done(remem = remember) {
    const s = sb();
    const { data: prof } = await s.rpc('najm_ensure_profile', { p_name: name || null, p_phone: phone || null });
    const { data: u } = await s.auth.getUser();
    if (u.user) localStorage.setItem('najm-last', JSON.stringify({ email: u.user.email, name: (prof as { full_name?: string } | null)?.full_name || name || undefined, avatar: (prof as { avatar_url?: string } | null)?.avatar_url || null }));
    if (remem) { localStorage.removeItem('najm-forget'); } else { localStorage.setItem('najm-forget', '1'); document.cookie = 'najm-alive=1; path=/; SameSite=Lax'; }
    const rf = localStorage.getItem('najm-ref'); if (rf) await s.rpc('najm_set_referrer', { p_code: rf }).then(() => localStorage.removeItem('najm-ref'), () => {});
    router.replace(next); router.refresh();
  }
  function friendly(m: string) {
    if (/Invalid login/i.test(m)) return t('الإيميل أو كلمة السر غلط', 'Wrong email or password');
    if (/not confirmed/i.test(m)) return t('لازم تأكّد إيميلك أول. شوف بريدك (وكمان الـ Spam).', 'Please confirm your email first (check spam too).');
    if (/already registered|already exists/i.test(m)) return t('هالإيميل عنده حساب. سجّل دخول بدل هيك.', 'This email already has an account. Log in instead.');
    if (/provider is not enabled|Unsupported provider/i.test(m)) return t('الدخول بجوجل بيتفعّل قريباً. استعمل الإيميل هلأ.', 'Google sign-in is coming soon. Use email for now.');
    if (/passkey_disabled|Passkey.*not enabled/i.test(m)) return t('الدخول بالبصمة بيتفعّل قريباً.', 'Fingerprint sign-in is coming soon.');
    if (/credential_not_found/i.test(m)) return t('ما في بصمة مسجّلة على هالجهاز. ادخل بالإيميل وفعّلها من حسابك.', 'No passkey on this device. Log in with email and enable it in your account.');
    if (/rate limit|too many/i.test(m)) return t('محاولات كتير. استنى دقيقة وجرّب.', 'Too many attempts. Wait a minute.');
    return m;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setOk('');
    const s = sb();
    if (mode === 'forgot') {
      setBusy('mail');
      const { error } = await s.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/auth/reset` });
      setBusy(''); if (error) setErr(friendly(error.message)); else setOk(t('بعتنالك رابط لتغيير كلمة السر. شوف إيميلك.', 'We sent you a reset link. Check your inbox.'));
      return;
    }
    if (mode === 'magic') {
      setBusy('mail');
      const { error } = await s.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: false } });
      setBusy(''); if (error) setErr(friendly(error.message)); else setOk(t('بعتنالك رابط دخول. افتحه من نفس الجهاز.', 'We emailed you a sign-in link. Open it on this device.'));
      return;
    }
    setBusy('pw');
    if (mode === 'signup') {
      if (!terms) { setErr(t('لازم توافق على الشروط', 'Please accept the terms')); setBusy(''); return; }
      const { data, error } = await s.auth.signUp({ email, password: pw, options: { data: { app: 'najm', full_name: name, phone }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
      if (error) { setErr(friendly(error.message)); setBusy(''); return; }
      if (!data.session) {
        const r = await s.auth.signInWithPassword({ email, password: pw });
        if (r.error) { setOk(t('انفتح حسابك! أكّد إيميلك من الرسالة اللي بعتناها، وبعدها سجّل دخول.', 'Account created! Confirm your email from the message we sent, then log in.')); setBusy(''); return; }
      }
      await done(true);
    } else {
      const { error } = await s.auth.signInWithPassword({ email, password: pw });
      if (error) { setErr(friendly(error.message)); setBusy(''); return; }
      await done();
    }
  }
  async function google() {
    setBusy('g'); setErr('');
    const { error } = await sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`, queryParams: { prompt: 'select_account' } } });
    if (error) { setErr(friendly(error.message)); setBusy(''); }
  }
  async function passkey() {
    setBusy('pk'); setErr('');
    try {
      const { error } = await sb().auth.signInWithPasskey();
      if (error) { setErr(friendly(error.message || String(error))); setBusy(''); return; }
      await done(true);
    } catch (e) { setErr(friendly(String((e as Error)?.message || e))); setBusy(''); }
  }

  const st = strength(pw);
  const title = mode === 'signup' ? t('افتح حسابك ببلاش', 'Create your free account') : mode === 'forgot' ? t('نسيت كلمة السر؟', 'Forgot your password?') : mode === 'magic' ? t('ادخل برابط على إيميلك', 'Sign in with an email link') : last?.name ? t(`أهلاً من جديد، ${last.name.split(' ')[0]}`, `Welcome back, ${last.name.split(' ')[0]}`) : t('أهلاً من جديد', 'Welcome back');
  const sub = mode === 'signup' ? t('1,000 كريدت هدية تبني فيهم أول موقع، بدون بطاقة.', '1,000 free credits for your first site. No card needed.') : mode === 'forgot' ? t('اكتب إيميلك ومنبعتلك رابط تغيّر فيه كلمة السر.', 'Enter your email and we will send a reset link.') : mode === 'magic' ? t('بدون كلمة سر: منبعتلك رابط بيدخلك بكبسة.', 'No password: we send a link that signs you in.') : t('كمّل مشاريعك من وين ما وقفت.', 'Pick up your projects where you left off.');

  return (
    <div className="au">
      <aside className="au-art">
        <Link href="/" className="au-logo"><Logo size={34} /></Link>
        <div className="au-art-in">
          <span className="au-chip"><Star size={12} /> {t('بلانت كرييتيف ماركتينج', 'Planet Creative Marketing')}</span>
          <h2>{t('موقعك، متجرك أو سستم شغلك… بجملة وحدة.', 'Your website, store or business system… from one sentence.')}</h2>
          <ul>
            <li><i>✓</i>{t('نجم بيكتب الكود قدامك وبيبني قسم ورا قسم', 'Najm writes the code live, section by section')}</li>
            <li><i>✓</i>{t('أنظمة كاملة: كاشير، مخزون، فواتير، عملاء', 'Full systems: POS, stock, invoices, CRM')}</li>
            <li><i>✓</i>{t('ادفع بانستاباي أو فودافون كاش', 'Pay with InstaPay or Vodafone Cash')}</li>
            <li><i>✓</i>{t('فريق حقيقي بيساعدك على الواتساب', 'A real team on WhatsApp')}</li>
          </ul>
          <div className="au-quote"><p>{t('«عملت منيو مطعمي وطلبات الواتساب بنص ساعة.»', '“I built my restaurant menu with WhatsApp orders in half an hour.”')}</p><small>{t('صاحب مطعم، القاهرة', 'Restaurant owner, Cairo')}</small></div>
        </div>
        <div className="au-orb" />
      </aside>

      <main className="au-main">
        <div className="au-top"><Link href="/" className="au-back">← {t('الرئيسية', 'Home')}</Link><Toggles /></div>
        <form className="au-form" onSubmit={submit}>
          {mode === 'login' && last?.email && (
            <div className="au-last"><span className="ab-av">{last.avatar ? <img src={last.avatar} alt="" /> : <span>{(last.name || last.email).slice(0, 1).toUpperCase()}</span>}</span><div><b>{last.name || last.email.split('@')[0]}</b><small dir="ltr">{last.email}</small></div><button type="button" className="ab-link" onClick={() => { setLast(null); setEmail(''); localStorage.removeItem('najm-last'); }}>{t('مش أنا', 'Not me')}</button></div>
          )}
          <h1>{title}</h1>
          <p className="muted">{sub}</p>

          {(mode === 'login' || mode === 'signup') && (
            <>
              <div className="au-social">
                <button type="button" className="au-sbtn" onClick={google} disabled={!!busy}>{busy === 'g' ? <span className="spin" /> : <G />} {t('كمّل بجوجل', 'Continue with Google')}</button>
                {mode === 'login' && passkeyOk && <button type="button" className="au-sbtn" onClick={passkey} disabled={!!busy}>{busy === 'pk' ? <span className="spin" /> : <FP />} {t('ادخل بالبصمة / Face ID', 'Fingerprint / Face ID')}</button>}
              </div>
              <div className="au-or"><span>{t('أو بالإيميل', 'or with email')}</span></div>
            </>
          )}

          {mode === 'signup' && (
            <div className="au-two">
              <label className="field">{t('الاسم', 'Name')}<input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required /></label>
              <label className="field">{t('رقم الواتساب', 'WhatsApp')}<input className="input" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} required pattern="[0-9+ ]{8,16}" /></label>
            </div>
          )}
          <label className="field">{t('الإيميل', 'Email')}<input className="input" dir="ltr" type="email" autoComplete={mode === 'login' ? 'username webauthn' : 'email'} value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          {(mode === 'login' || mode === 'signup') && (
            <label className="field">
              <span className="au-lbl">{t('كلمة السر', 'Password')}{mode === 'login' && <button type="button" className="ab-link" onClick={() => setMode('forgot')}>{t('نسيتها؟', 'Forgot?')}</button>}</span>
              <span className="au-pw"><input className="input" dir="ltr" type={show ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'signup' ? 8 : 6} value={pw} onChange={(e) => setPw(e.target.value)} required /><button type="button" onClick={() => setShow(!show)} aria-label="show"><Eye off={show} /></button></span>
              {mode === 'signup' && pw && <span className="au-meter"><i className={'s' + st} style={{ width: st * 25 + '%' }} /><em>{[t('ضعيفة', 'Weak'), t('ضعيفة', 'Weak'), t('مقبولة', 'Fair'), t('قوية', 'Strong'), t('قوية جداً', 'Very strong')][st]}</em></span>}
            </label>
          )}
          {mode === 'login' && <label className="au-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>{t('تذكّرني على هالجهاز', 'Remember me on this device')}</span></label>}
          {mode === 'signup' && <label className="au-check"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><span>{t('موافق على شروط الاستخدام وسياسة الخصوصية', 'I agree to the terms and privacy policy')}</span></label>}

          {err && <div className="au-err">{err === 'LINK' ? t('الرابط انتهى أو انستعمل قبل. اطلب رابط جديد.', 'The link expired or was used. Request a new one.') : err}</div>}
          {ok && <div className="au-ok">{ok}</div>}

          <button className="btn btn-mint au-go" disabled={!!busy}>{busy === 'pw' || busy === 'mail' ? <span className="spin" /> : mode === 'signup' ? t('افتح الحساب', 'Create account') : mode === 'forgot' ? t('ابعتلي الرابط', 'Send reset link') : mode === 'magic' ? t('ابعتلي رابط الدخول', 'Email me a link') : t('دخول', 'Log in')}</button>

          {mode === 'login' && <button type="button" className="au-alt" onClick={() => setMode('magic')}>{t('ادخل بدون كلمة سر (رابط على الإيميل)', 'Sign in without a password (email link)')}</button>}
          {(mode === 'forgot' || mode === 'magic') && <button type="button" className="au-alt" onClick={() => setMode('login')}>← {t('رجوع للدخول', 'Back to log in')}</button>}

          <p className="au-switch">
            {mode === 'signup' ? <>{t('عندك حساب؟', 'Have an account?')} <Link href={'/login?next=' + encodeURIComponent(next)}>{t('سجّل دخول', 'Log in')}</Link></>
              : <>{t('جديد على نجم؟', 'New to Najm?')} <Link href={'/signup?next=' + encodeURIComponent(next)}>{t('افتح حساب ببلاش', 'Create a free account')}</Link></>}
          </p>
          <p className="au-secure">{t('اتصال مشفّر. ما منشارك بياناتك مع حدا.', 'Encrypted connection. We never share your data.')}</p>
        </form>
      </main>
    </div>
  );
}
