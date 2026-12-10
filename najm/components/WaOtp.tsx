'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { MessageCircle } from 'lucide-react';
import { useUI } from './providers';

export type OtpCfg = { send: boolean; tap: boolean; login: boolean };
const WA = () => <MessageCircle size={19} strokeWidth={2} aria-hidden />;
const digits = (s: string) => s.replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/\D/g, '');

// Activation or sign-in through WhatsApp: a code that fills itself (keyboard suggestion, paste, one field),
// or one tap that sends a ready message from the user's own WhatsApp with nothing to type.
export function WaOtp({ purpose, cfg, phone: initial = '', onDone, onLater }: { purpose: 'verify' | 'login'; cfg: OtpCfg; phone?: string; onDone: () => void; onLater?: () => void }) {
  const { t, lang } = useUI();
  const [phone, setPhone] = useState(initial);
  const [step, setStep] = useState<'phone' | 'code' | 'tap' | 'ok'>('phone');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'' | 'send' | 'tap' | 'check'>('');
  const [err, setErr] = useState('');
  const [tap, setTap] = useState<string | null>(null);
  const [qr, setQr] = useState('');
  const [wait, setWait] = useState(0);
  const [canPaste, setCanPaste] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  const finished = useRef(false);

  useEffect(() => { setCanPaste(!!navigator.clipboard?.readText); }, []);
  useEffect(() => { if (wait <= 0) return; const i = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(i); }, [wait]);

  const say = (e: string, left?: number) => ({
    phone: t('اكتب رقم واتساب صحيحاً مع رمز الدولة، مثل 201001234567+، أو رقماً مصرياً يبدأ بـ 01.', 'Enter a valid WhatsApp number with country code, like +201001234567.'),
    wait: t('أرسلنا رمزاً قبل لحظات. انتظر قليلاً ثم اطلب رمزاً جديداً.', 'A code was just sent. Wait a moment before asking again.'),
    rate: t('طلبات كثيرة لهذا الرقم. حاول بعد ساعة.', 'Too many requests for this number. Try again in an hour.'),
    phone_used: t('هذا الرقم مفعّل على حساب آخر.', 'This number is already active on another account.'),
    send_failed: t('تعذّر إرسال الرمز إلى هذا الرقم. تأكد أنه رقم واتساب.', 'We could not send the code. Make sure this number is on WhatsApp.'),
    wrong: left != null ? t(`الرمز غير صحيح. بقيت ${left} محاولات.`, `Wrong code. ${left} tries left.`) : t('الرمز غير صحيح.', 'Wrong code.'),
    locked: t('محاولات كثيرة. اطلب رمزاً جديداً.', 'Too many tries. Request a new code.'),
    expired: t('انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 'The code expired. Request a new one.'),
    denied: t('رُفض الطلب من واتساب.', 'The request was declined on WhatsApp.'),
    no_account: t('لا يوجد حساب مفعّل بهذا الرقم. أنشئ حساباً ثم فعّل رقمك.', 'No account is active on this number. Create an account first.'),
    auth: t('سجّل الدخول أولاً.', 'Log in first.'),
    off: t('التفعيل عبر واتساب غير متاح الآن.', 'WhatsApp activation is not available right now.'),
  } as Record<string, string>)[e] || t('حدث خطأ. حاول مجدداً.', 'Something went wrong. Try again.');

  async function api(body: Record<string, unknown>) {
    const r = await fetch('/api/otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, lang }) });
    return (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; status?: string; sent?: boolean; tap?: string | null; left?: number };
  }
  function win() { if (finished.current) return; finished.current = true; setStep('ok'); setErr(''); setTimeout(onDone, 900); }
  function settle(st?: string, left?: number) {
    if (st === 'done') return win();
    if (st === 'confirm') { setConfirming(true); return; }
    if (!st || st === 'pending' || st === 'none') return;
    setConfirming(false); setErr(say(st, left)); setCode('');
    if (st !== 'wrong') { setStep('phone'); setTap(null); }
  }

  async function start(send: boolean) {
    setErr(''); setBusy(send ? 'send' : 'tap'); setCode(''); setConfirming(false);
    const r = await api({ action: 'start', purpose, phone, send });
    setBusy('');
    if (!r.ok) { setErr(say(r.error || 'fail')); return; }
    setTap(r.tap || null);
    if (r.tap) QRCode.toDataURL(r.tap, { margin: 1, width: 220 }).then(setQr, () => setQr(''));
    if (send && r.sent) { setStep('code'); setWait(45); setTimeout(() => inp.current?.focus(), 60); }
    else if (r.tap) setStep('tap');
    else setErr(say('send_failed'));
  }
  async function check(v: string) {
    if (busy === 'check') return;
    setBusy('check'); setErr('');
    const r = await api({ action: 'check', code: v });
    setBusy(''); settle(r.status, r.left);
    if (r.status === 'wrong') setTimeout(() => inp.current?.focus(), 30);
  }
  function type(v: string) {
    const d = digits(v).slice(0, 6); setCode(d); setErr('');
    if (d.length === 6) check(d);
  }
  async function paste() {
    try { const d = digits(await navigator.clipboard.readText()); const m = d.match(/\d{6}/); if (m) type(m[0]); else inp.current?.focus(); } catch { inp.current?.focus(); }
  }

  // while waiting: ask the server every few seconds, and at once when the user comes back from WhatsApp
  useEffect(() => {
    if (step !== 'code' && step !== 'tap') return;
    let dead = false;
    const poll = async () => { if (dead || finished.current || document.hidden) return; const r = await api({ action: 'poll' }); if (!dead) settle(r.status); };
    const i = setInterval(poll, 2500);
    const vis = () => { if (!document.hidden) { poll(); if (step === 'code') inp.current?.focus(); } };
    document.addEventListener('visibilitychange', vis); window.addEventListener('focus', vis);
    return () => { dead = true; clearInterval(i); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', vis); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (step === 'ok') return (<div className="wo wo-ok" role="status"><span className="wo-tick"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span><b>{purpose === 'login' ? t('تم التحقق. جارٍ فتح حسابك.', 'Verified. Opening your account.') : t('تم تفعيل رقمك.', 'Your number is active.')}</b></div>);

  return (
    <div className="wo">
      {step === 'phone' && (<>
        {cfg.send && <label className="field">{t('رقم واتساب', 'WhatsApp number')}<input className="input" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => { setPhone(e.target.value); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); start(true); } }} /></label>}
        {err && <div className="au-err">{err}</div>}
        {cfg.send && <button type="button" className="btn btn-dark au-go" disabled={!!busy || !phone.trim()} onClick={() => start(true)}>{busy === 'send' ? <span className="spin" /> : <WA />} {t('أرسل الرمز عبر واتساب', 'Send the code on WhatsApp')}</button>}
        {cfg.tap && <button type="button" className={cfg.send ? 'au-sbtn' : 'btn btn-dark au-go'} disabled={!!busy} onClick={() => start(false)}>{busy === 'tap' ? <span className="spin" /> : !cfg.send ? <WA /> : null} {t('تأكيد بضغطة واحدة دون رمز', 'Confirm in one tap, no code')}</button>}
        <p className="wo-note">{t('يصلك الرمز في واتساب ويُملأ هنا تلقائياً. صالح لعشر دقائق.', 'The code arrives on WhatsApp and fills in here. Valid for ten minutes.')}</p>
      </>)}

      {step === 'code' && (<>
        <p className="wo-to">{t('أرسلنا رمزاً من 6 أرقام إلى واتساب', 'We sent a 6-digit code to WhatsApp')} <b dir="ltr">{phone}</b> <button type="button" className="ab-link" onClick={() => { setStep('phone'); setErr(''); }}>{t('تغيير', 'Change')}</button></p>
        <div className={'wo-cells' + (err ? ' bad' : '') + (busy === 'check' ? ' busy' : '')} onClick={() => inp.current?.focus()}>
          {Array.from({ length: 6 }, (_, i) => <span key={i} className={'wo-cell' + (i === Math.min(code.length, 5) ? ' on' : '') + (code[i] ? ' full' : '')}>{code[i] || ''}</span>)}
          <input ref={inp} className="wo-in" dir="ltr" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" name="otp" id="otp" maxLength={12} aria-label={t('رمز التفعيل', 'Verification code')} value={code} onChange={(e) => type(e.target.value)} onPaste={(e) => { e.preventDefault(); const m = digits(e.clipboardData.getData('text')).match(/\d{6}/); if (m) type(m[0]); }} disabled={busy === 'check'} />
        </div>
        {err && <div className="au-err">{err}</div>}
        <div className="wo-row">
          {canPaste && <button type="button" className="au-sbtn wo-paste" onClick={paste}>{t('لصق الرمز', 'Paste code')}</button>}
          <button type="button" className="ab-link" disabled={wait > 0 || !!busy} onClick={() => start(true)}>{wait > 0 ? t(`إعادة الإرسال بعد ${wait} ث`, `Resend in ${wait}s`) : t('إعادة إرسال الرمز', 'Resend code')}</button>
        </div>
        {tap && <a className="wo-alt" href={tap} target="_blank" rel="noopener noreferrer">{t('لم يصلك الرمز؟ أكّد بضغطة واحدة من واتساب', 'No code? Confirm in one tap from WhatsApp')}</a>}
      </>)}

      {step === 'tap' && tap && (<>
        {confirming
          ? <div className="wo-wait"><span className="spin" /> {t('وصلت رسالتك. اضغط «نعم، أنا» في واتساب لإتمام الدخول.', 'Message received. Tap “Yes, it is me” on WhatsApp to finish.')}</div>
          : <>
            <ol className="wo-steps"><li>{t('افتح واتساب من الزر أدناه.', 'Open WhatsApp with the button below.')}</li><li>{t('أرسل الرسالة الجاهزة كما هي.', 'Send the ready message as it is.')}</li><li>{purpose === 'login' ? t('عُد إلى هنا، ويكتمل الدخول تلقائياً.', 'Come back here. Sign-in completes by itself.') : t('عُد إلى هنا، ويكتمل التفعيل تلقائياً.', 'Come back here. It completes by itself.')}</li></ol>
            <a className="btn btn-dark au-go" href={tap} target="_blank" rel="noopener noreferrer"><WA /> {t('افتح واتساب', 'Open WhatsApp')}</a>
            {qr && <div className="wo-qr"><img src={qr} alt="" width={132} height={132} /><small>{t('على الحاسوب؟ امسح الرمز بكاميرا هاتفك.', 'On a computer? Scan with your phone camera.')}</small></div>}
            <div className="wo-wait"><span className="spin" /> {t('بانتظار رسالتك على واتساب', 'Waiting for your WhatsApp message')}</div>
          </>}
        {err && <div className="au-err">{err}</div>}
        <button type="button" className="ab-link" onClick={() => { setStep('phone'); setErr(''); setConfirming(false); }}>{t('رجوع', 'Back')}</button>
      </>)}

      {onLater && <button type="button" className="au-alt" onClick={onLater}>{t('تفعيل الرقم لاحقاً', 'Activate later')}</button>}
    </div>
  );
}
