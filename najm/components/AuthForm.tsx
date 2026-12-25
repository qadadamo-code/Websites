'use client';
import { weakPassword, weakPasswordText, PW_MIN } from '@/lib/password';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Logo, Star } from './Logo';
import { Toggles } from './Header';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';
import { WaOtp, type OtpCfg } from './WaOtp';
import { MfaStep } from './MfaStep';
import { mfaNeeded } from '@/lib/mfa';
import { MessageCircle } from 'lucide-react';

type Mode = 'login' | 'signup' | 'forgot' | 'magic' | 'wa' | 'activate' | 'mfa';
type Last = { email: string; name?: string; avatar?: string | null };

const G = () => (<svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>);
const FP = () => (<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 11v3M8.5 8.5A5 5 0 0117 12v1.5M7 12a5 5 0 001 3M12 3a9 9 0 019 9v1M3 12a9 9 0 013-6.7M9.5 21a12 12 0 01-1.6-4.2M14.5 20.5c.6-1.6 1-3.5 1-5.5v-1a3.5 3.5 0 00-7 0v1" /></svg>);
const Eye = ({ off }: { off?: boolean }) => (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">{off ? <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.7 9.7 0 0112 5c6 0 9.5 7 9.5 7a17 17 0 01-3.1 3.9M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 19 12 19c1.6 0 3-.4 4.3-1" /> : <><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></>}</svg>);

function strength(pw: string) {
  let s = 0; if (pw.length >= 10) s++; if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) s++;
  return s;
}

export function AuthForm({ mode: initial }: { mode: 'login' | 'signup' }) {
  const { t, lang } = useUI(); const router = useRouter(); const sp = useSearchParams();
  const rawNext = sp.get('next') || '/dashboard';
  // only paths inside this site: never an outside address or a script link
  const next = /^\/(?![\/\\])/.test(rawNext) && !/[\x00-\x1f]/.test(rawNext) ? rawNext : '/dashboard';
  const [mode, setMode] = useState<Mode>(initial);
  const [name, setName] = useState(''); const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true); const [terms, setTerms] = useState(true);
  const [err, setErr] = useState(sp.get('error') === 'link' ? 'LINK' : ''); const [ok, setOk] = useState(''); const [busy, setBusy] = useState<'' | 'pw' | 'g' | 'pk' | 'mail'>('');
  const [last, setLast] = useState<Last | null>(null); const [passkeyOk, setPasskeyOk] = useState(false);
  const [otp, setOtp] = useState<OtpCfg>({ send: false, tap: false, login: false });

  useEffect(() => {
    try { const l = JSON.parse(localStorage.getItem('najm-last') || 'null'); if (l?.email) { setLast(l); if (initial === 'login') setEmail(l.email); } } catch { /* none */ }
    setPasskeyOk(typeof window !== 'undefined' && !!window.PublicKeyCredential);
    // A session that still owes the authenticator code is not signed in yet: show the code step instead of leaving.
    sb().auth.getUser().then(async ({ data }) => { if (!data.user) return; if (await mfaNeeded()) setMode('mfa'); else router.replace(next); });
    fetch('/api/otp').then((r) => r.json()).then((c) => setOtp({ send: !!c.send, tap: !!c.tap, login: !!c.login }), () => {});
  }, []); // eslint-disable-line
  useEffect(() => { setErr(''); setOk(''); }, [mode]);

  async function done(remem = remember) {
    const s = sb();
    // Two-step verification: an account with an authenticator app must enter its code before anything else.
    if (await mfaNeeded()) { setBusy(''); setMode('mfa'); return; }
    const { data: prof } = await s.rpc('najm_ensure_profile', { p_name: name || null, p_phone: phone || null });
    const { data: u } = await s.auth.getUser();
    if (u.user) localStorage.setItem('najm-last', JSON.stringify({ email: u.user.email, name: (prof as { full_name?: string } | null)?.full_name || name || undefined, avatar: (prof as { avatar_url?: string } | null)?.avatar_url || null }));
    if (remem) { localStorage.removeItem('najm-forget'); } else { localStorage.setItem('najm-forget', '1'); document.cookie = 'najm-alive=1; path=/; SameSite=Lax'; }
    const rf = localStorage.getItem('najm-ref'); if (rf) await s.rpc('najm_set_referrer', { p_code: rf }).then(() => localStorage.removeItem('najm-ref'), () => {});
    router.replace(next); router.refresh();
  }
  function friendly(m: string) {
    if (/Invalid login/i.test(m)) return t('البريد الإلكتروني أو كلمة المرور غير صحيحة', 'Wrong email or password');
    if (/not confirmed/i.test(m)) return t('يجب تأكيد بريدك الإلكتروني أولاً. تحقق من صندوق الوارد ومجلد الرسائل غير المرغوبة.', 'Please confirm your email first (check spam too).');
    if (/already registered|already exists/i.test(m)) return t('هذا البريد مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك.', 'This email already has an account. Log in instead.');
    if (/provider is not enabled|Unsupported provider/i.test(m)) return t('الدخول بحساب Google غير مفعّل بعد. استخدم البريد الإلكتروني حالياً.', 'Google sign-in is coming soon. Use email for now.');
    if (/passkey_disabled|Passkey.*not enabled/i.test(m)) return t('الدخول بمفتاح المرور غير مفعّل بعد.', 'Fingerprint sign-in is coming soon.');
    if (/credential_not_found/i.test(m)) return t('لا يوجد مفتاح مرور على هذا الجهاز. سجّل الدخول بالبريد ثم فعّله من حسابك.', 'No passkey on this device. Log in with email and enable it in your account.');
    if (/rate limit|too many/i.test(m)) return t('محاولات كثيرة. انتظر دقيقة ثم حاول مجدداً.', 'Too many attempts. Wait a minute.');
    return m;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'mfa' || mode === 'wa' || mode === 'activate') return;
    setErr(''); setOk('');
    const s = sb();
    if (mode === 'forgot') {
      setBusy('mail');
      const { error } = await s.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/auth/reset` });
      setBusy(''); if (error) setErr(friendly(error.message)); else setOk(t('أرسلنا رابطاً لتغيير كلمة المرور إلى بريدك.', 'We sent you a reset link. Check your inbox.'));
      return;
    }
    if (mode === 'magic') {
      setBusy('mail');
      const { error } = await s.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: false } });
      setBusy(''); if (error) setErr(friendly(error.message)); else setOk(t('أرسلنا رابط الدخول إلى بريدك. افتحه من الجهاز نفسه.', 'We emailed you a sign-in link. Open it on this device.'));
      return;
    }
    setBusy('pw');
    if (mode === 'signup') {
      if (!terms) { setErr(t('يجب الموافقة على الشروط', 'Please accept the terms')); setBusy(''); return; }
      const weak = weakPassword(pw, email); if (weak) { setErr(weakPasswordText(weak, t)); setBusy(''); return; }
      const { data, error } = await s.auth.signUp({ email, password: pw, options: { data: { app: 'najm', full_name: name, phone }, emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
      if (error) { setErr(friendly(error.message)); setBusy(''); return; }
      if (!data.session) {
        const r = await s.auth.signInWithPassword({ email, password: pw });
        if (r.error) { setOk(t('أُنشئ حسابك. أكّد بريدك من الرسالة التي أرسلناها، ثم سجّل الدخول.', 'Account created! Confirm your email from the message we sent, then log in.')); setBusy(''); return; }
      }
      if (otp.send || otp.tap) { setBusy(''); setMode('activate'); return; }
      await done(true);
    } else {
      const { error } = await s.auth.signInWithPassword({ email, password: pw });
      if (error) { setErr(friendly(error.message)); setBusy(''); return; }
      await done();
    }
  }
  async function googleRedirect() {
    const { error } = await sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`, queryParams: { prompt: 'select_account' } } });
    if (error) { setErr(friendly(error.message)); setBusy(''); }
  }
  // Google sign-in inside Najm's own page (shows Najm's domain, not the database address).
  // Uses Google's official button; falls back to the redirect flow when the client id is not set.
  const gsiBox = useRef<HTMLDivElement>(null);
  const [gsiOn, setGsiOn] = useState(false);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  useEffect(() => {
    if (!clientId || mode !== 'login' && mode !== 'signup') return;
    let dead = false;
    (async () => {
      try {
        type Gsi = { accounts: { id: { initialize: (o: Record<string, unknown>) => void; renderButton: (el: HTMLElement, o: Record<string, unknown>) => void } } };
        const w = window as unknown as { google?: Gsi };
        if (!w.google?.accounts?.id) {
          await new Promise<void>((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client?hl=' + lang; sc.async = true; sc.onload = () => res(); sc.onerror = () => rej(new Error('gsi')); document.head.appendChild(sc); });
        }
        if (dead || !gsiBox.current) return;
        const raw = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
        const hashed = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))), (b) => b.toString(16).padStart(2, '0')).join('');
        w.google!.accounts.id.initialize({
          client_id: clientId, nonce: hashed, use_fedcm_for_button: true, context: mode === 'signup' ? 'signup' : 'signin',
          callback: async (r: { credential?: string }) => {
            if (!r.credential) return;
            setBusy('g'); setErr('');
            const { error } = await sb().auth.signInWithIdToken({ provider: 'google', token: r.credential, nonce: raw });
            if (error) { setErr(friendly(error.message)); setBusy(''); return; }
            await done(true);
          },
        });
        gsiBox.current.innerHTML = '';
        w.google!.accounts.id.renderButton(gsiBox.current, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: mode === 'signup' ? 'signup_with' : 'continue_with', logo_alignment: 'center', width: Math.min(400, gsiBox.current.offsetWidth || 360), locale: lang });
        setGsiOn(true);
      } catch { setGsiOn(false); }
    })();
    return () => { dead = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, mode, lang]);
  async function google() { setBusy('g'); setErr(''); await googleRedirect(); }
  async function passkey() {
    setBusy('pk'); setErr('');
    try {
      const { error } = await sb().auth.signInWithPasskey();
      if (error) { setErr(friendly(error.message || String(error))); setBusy(''); return; }
      await done(true);
    } catch (e) { setErr(friendly(String((e as Error)?.message || e))); setBusy(''); }
  }

  const st = strength(pw);
  const title = mode === 'mfa' ? t('التحقق بخطوتين', 'Two-step verification') : mode === 'wa' ? t('الدخول عبر واتساب', 'Sign in with WhatsApp') : mode === 'activate' ? t('فعّل رقمك على واتساب', 'Activate your WhatsApp number') : mode === 'signup' ? t('أنشئ حساباً مجانياً', 'Create your free account') : mode === 'forgot' ? t('نسيت كلمة المرور؟', 'Forgot your password?') : mode === 'magic' ? t('الدخول برابط عبر البريد', 'Sign in with an email link') : last?.name ? t(`مرحباً بعودتك، ${last.name.split(' ')[0]}`, `Welcome back, ${last.name.split(' ')[0]}`) : t('مرحباً بعودتك', 'Welcome back');
  const sub = mode === 'mfa' ? t('افتح تطبيق المصادقة على جوالك وأدخل الرمز الظاهر لحساب نجم.', 'Open the authenticator app on your phone and enter the code shown for Najm.') : mode === 'wa' ? t('ادخل برقمك المفعّل في نجم، دون كلمة مرور.', 'Sign in with the number active on your Najm account. No password.') : mode === 'activate' ? t('خطوة واحدة تحمي حسابك وتتيح لك الدخول لاحقاً برقمك دون كلمة مرور.', 'One step that protects your account and lets you sign in with your number later.') : mode === 'signup' ? t('شاهد شكل موقعك مجاناً، ثم اختر باقتك لإكماله. بلا بطاقة دفع.', 'See your site’s look for free, then pick a plan to finish it. No card needed.') : mode === 'forgot' ? t('أدخل بريدك وسنرسل لك رابطاً لتغيير كلمة المرور.', 'Enter your email and we will send a reset link.') : mode === 'magic' ? t('دون كلمة مرور: نرسل لك رابطاً للدخول مباشرة.', 'No password: we send a link that signs you in.') : t('تابع مشاريعك من حيث توقفت.', 'Pick up your projects where you left off.');

  return (
    <div className="au">
      <aside className="au-art">
        <Link href="/" className="au-logo"><Logo size={34} /></Link>
        <div className="au-art-in">
          <span className="au-chip"><Star size={12} /> {t('بلانت كرييتيف ماركتينج', 'Planet Creative Marketing')}</span>
          <h2>{t('موقعك أو متجرك أو نظام عملك، بجملة واحدة.', 'Your website, store or business system… from one sentence.')}</h2>
          <ul>
            <li><i>✓</i>{t('يكتب نجم الكود أمامك ويبني الأقسام واحداً تلو الآخر', 'Najm writes the code live, section by section')}</li>
            <li><i>✓</i>{t('أنظمة كاملة: نقاط بيع، مخزون، فواتير، عملاء', 'Full systems: POS, stock, invoices, CRM')}</li>
            <li><i>✓</i>{t('الدفع عبر إنستاباي أو فودافون كاش', 'Pay with InstaPay or Vodafone Cash')}</li>
            <li><i>✓</i>{t('مراجعة جودة تلقائية بعد كل بناء وتعديل', 'An automatic quality review after every build and edit')}</li>
          </ul>
        </div>
        <div className="au-orb" />
      </aside>

      <main className="au-main">
        <div className="au-top"><Link href="/" className="au-back">← {t('الرئيسية', 'Home')}</Link><Toggles /></div>
        <form className="au-form" onSubmit={submit}>
          {mode === 'login' && last?.email && (
            <div className="au-last"><span className="ab-av">{last.avatar ? <img src={last.avatar} alt="" /> : <span>{(last.name || last.email).slice(0, 1).toUpperCase()}</span>}</span><div><b>{last.name || last.email.split('@')[0]}</b><small dir="ltr">{last.email}</small></div><button type="button" className="ab-link" onClick={() => { setLast(null); setEmail(''); localStorage.removeItem('najm-last'); }}>{t('لست أنا', 'Not me')}</button></div>
          )}
          <h1>{title}</h1>
          <p className="muted">{sub}</p>

          {(mode === 'login' || mode === 'signup') && (
            <>
              <div className="au-social">
                <div ref={gsiBox} className="au-gsi" style={{ display: gsiOn ? 'flex' : 'none', justifyContent: 'center', minHeight: 44 }} />
                {!gsiOn && <button type="button" className="au-sbtn" onClick={google} disabled={!!busy}>{busy === 'g' ? <span className="spin" /> : <G />} {t('المتابعة بحساب Google', 'Continue with Google')}</button>}
                {mode === 'login' && otp.login && <button type="button" className="au-sbtn" onClick={() => setMode('wa')} disabled={!!busy}><MessageCircle size={19} strokeWidth={2} /> {t('الدخول عبر واتساب', 'Sign in with WhatsApp')}</button>}
                {mode === 'login' && passkeyOk && <button type="button" className="au-sbtn" onClick={passkey} disabled={!!busy}>{busy === 'pk' ? <span className="spin" /> : <FP />} {t('الدخول بمفتاح المرور', 'Fingerprint / Face ID')}</button>}
              </div>
              <div className="au-or"><span>{t('أو بالبريد الإلكتروني', 'or with email')}</span></div>
            </>
          )}

          {mode === 'wa' && <WaOtp purpose="login" cfg={otp} onDone={() => done(true)} />}
          {mode === 'mfa' && <MfaStep onDone={() => done()} onCancel={() => { setMode('login'); setPw(''); }} />}
          {mode === 'activate' && <WaOtp purpose="verify" cfg={otp} phone={phone} onDone={() => done(true)} onLater={() => done(true)} />}
          {mode !== 'wa' && mode !== 'activate' && mode !== 'mfa' && (<>
          {mode === 'signup' && (
            <div className="au-two">
              <label className="field">{t('الاسم', 'Name')}<input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required /></label>
              <label className="field">{t('رقم واتساب', 'WhatsApp')}<input className="input" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} required pattern="[0-9+ ]{8,16}" /></label>
            </div>
          )}
          <label className="field">{t('البريد الإلكتروني', 'Email')}<input className="input" dir="ltr" type="email" autoComplete={mode === 'login' ? 'username webauthn' : 'email'} value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          {(mode === 'login' || mode === 'signup') && (
            <label className="field">
              <span className="au-lbl">{t('كلمة المرور', 'Password')}{mode === 'login' && <button type="button" className="ab-link" onClick={() => setMode('forgot')}>{t('نسيتها؟', 'Forgot?')}</button>}</span>
              <span className="au-pw"><input className="input" dir="ltr" type={show ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'signup' ? PW_MIN : 6} value={pw} onChange={(e) => setPw(e.target.value)} required /><button type="button" onClick={() => setShow(!show)} aria-label="show"><Eye off={show} /></button></span>
              {mode === 'signup' && pw && <span className="au-meter"><i className={'s' + st} style={{ width: st * 25 + '%' }} /><em>{[t('ضعيفة', 'Weak'), t('ضعيفة', 'Weak'), t('مقبولة', 'Fair'), t('قوية', 'Strong'), t('قوية جداً', 'Very strong')][st]}</em></span>}
            </label>
          )}
          {mode === 'login' && <label className="au-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>{t('تذكّرني على هذا الجهاز', 'Remember me on this device')}</span></label>}
          {mode === 'signup' && <label className="au-check"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><span>{t('أوافق على شروط الاستخدام وسياسة الخصوصية', 'I agree to the terms and privacy policy')}</span></label>}

          {err && <div className="au-err">{err === 'LINK' ? t('انتهت صلاحية الرابط أو استُخدم مسبقاً. اطلب رابطاً جديداً.', 'The link expired or was used. Request a new one.') : err}</div>}
          {ok && <div className="au-ok">{ok}</div>}

          <button className="btn btn-mint au-go" disabled={!!busy}>{busy === 'pw' || busy === 'mail' ? <span className="spin" /> : mode === 'signup' ? t('إنشاء الحساب', 'Create account') : mode === 'forgot' ? t('أرسل الرابط', 'Send reset link') : mode === 'magic' ? t('أرسل رابط الدخول', 'Email me a link') : t('تسجيل الدخول', 'Log in')}</button>

          </>)}

          {mode === 'login' && <button type="button" className="au-alt" onClick={() => setMode('magic')}>{t('الدخول دون كلمة مرور (رابط عبر البريد)', 'Sign in without a password (email link)')}</button>}
          {(mode === 'forgot' || mode === 'magic' || mode === 'wa') && <button type="button" className="au-alt" onClick={() => setMode('login')}>← {t('العودة لتسجيل الدخول', 'Back to log in')}</button>}

          {mode !== 'activate' && mode !== 'mfa' && <p className="au-switch">
            {mode === 'signup' ? <>{t('لديك حساب؟', 'Have an account?')} <Link href={'/login?next=' + encodeURIComponent(next)}>{t('سجّل الدخول', 'Log in')}</Link></>
              : <>{t('جديد في نجم؟', 'New to Najm?')} <Link href={'/signup?next=' + encodeURIComponent(next)}>{t('أنشئ حساباً مجانياً', 'Create a free account')}</Link></>}
          </p>}
          <p className="au-secure">{t('اتصال مشفّر. لا نشارك بياناتك مع أي جهة.', 'Encrypted connection. We never share your data.')}</p>
        </form>
      </main>
    </div>
  );
}
