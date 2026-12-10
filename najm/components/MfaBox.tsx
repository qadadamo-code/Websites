'use client';
import { useEffect, useState } from 'react';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';

type F = { id: string; friendly_name?: string; status: string; created_at: string };
type Enr = { id: string; qr: string; secret: string };

/** Two-step verification with an authenticator app (TOTP): add, confirm with a code, list and remove. */
export function MfaBox() {
  const { t } = useUI();
  const [factors, setFactors] = useState<F[] | null>(null);
  const [enr, setEnr] = useState<Enr | null>(null);
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [off, setOff] = useState(false);

  async function load() {
    const { data, error } = await sb().auth.mfa.listFactors();
    if (error) { setOff(true); return; }
    setFactors(((data?.all || []) as F[]).filter((f) => (f as unknown as { factor_type: string }).factor_type === 'totp' && f.status === 'verified'));
  }
  useEffect(() => { load(); }, []);

  async function start() {
    setBusy(true); setMsg(null);
    const a = sb().auth.mfa;
    // An earlier setup that was never confirmed would block a new one: clear it first.
    const { data: l } = await a.listFactors();
    for (const f of (l?.all || []) as F[]) if (f.status !== 'verified') await a.unenroll({ factorId: f.id }).catch(() => {});
    const { data, error } = await a.enroll({ factorType: 'totp', friendlyName: 'Najm ' + new Date().toISOString().slice(0, 16).replace('T', ' ') });
    setBusy(false);
    if (error || !data) { setOff(true); return; }
    setEnr({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }); setCode('');
  }
  async function verify() {
    if (!enr || code.length !== 6 || busy) return;
    setBusy(true); setMsg(null);
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: enr.id, code });
    setBusy(false);
    if (error) { setCode(''); setMsg({ ok: false, text: t('الرمز غير صحيح. أدخل الرمز الظاهر الآن في التطبيق.', 'Wrong code. Enter the code shown now in the app.') }); return; }
    setEnr(null); setCode('');
    setMsg({ ok: true, text: t('فُعّل التحقق بخطوتين. سنطلب الرمز من التطبيق في كل تسجيل دخول جديد.', 'Two-step verification is on. We will ask for the app code at every new sign-in.') });
    load();
  }
  async function cancel() {
    if (enr) await sb().auth.mfa.unenroll({ factorId: enr.id }).catch(() => {});
    setEnr(null); setCode('');
  }
  async function remove(f: F) {
    if (!window.confirm(t('إيقاف التحقق بخطوتين لهذا التطبيق؟ سيصبح حسابك محمياً بكلمة المرور وحدها.', 'Turn off two-step verification for this app? Your account will rely on the password alone.'))) return;
    setBusy(true); setMsg(null);
    const { error } = await sb().auth.mfa.unenroll({ factorId: f.id });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: t('تعذّر الإيقاف. سجّل الخروج ثم ادخل من جديد بالرمز وحاول مرة أخرى.', 'Could not turn it off. Sign out, sign in again with your code, then retry.') }); return; }
    await sb().auth.refreshSession().catch(() => {});
    setMsg({ ok: true, text: t('أُوقف التحقق بخطوتين لهذا التطبيق.', 'Two-step verification was turned off for this app.') });
    load();
  }

  if (off) return (
    <div className="au-pk" style={{ marginTop: 14 }}>
      <div className="au-pk-row"><span>{t('التحقق بخطوتين عبر تطبيق المصادقة', 'Two-step verification with an authenticator app')}</span><small className="muted">{t('غير متاح حالياً', 'Not available yet')}</small></div>
    </div>
  );
  if (!factors) return null;
  return (
    <div className="au-pk" style={{ marginTop: 14 }}>
      <div className="au-pk-row">
        <span>{t('التحقق بخطوتين عبر تطبيق المصادقة', 'Two-step verification with an authenticator app')}{factors.length > 0 && <> <span className="badge live">{t('مفعّل', 'On')}</span></>}</span>
        {!enr && <button className="btn btn-ghost" onClick={start} disabled={busy}>{busy && !factors.length ? <span className="spin" /> : factors.length ? t('إضافة تطبيق آخر', 'Add another app') : t('تفعيل', 'Turn on')}</button>}
      </div>
      {!enr && factors.length === 0 && <p className="muted" style={{ fontSize: 13.5, marginTop: 6 }}>{t('بعد التفعيل يطلب نجم رمزاً من ستة أرقام من تطبيق مثل Google Authenticator أو Microsoft Authenticator عند كل تسجيل دخول، حتى لو عرف أحدٌ كلمة مرورك.', 'Once on, Najm asks for a six digit code from an app such as Google Authenticator or Microsoft Authenticator at each sign-in, even if someone knows your password.')}</p>}
      {factors.length > 0 && !enr && (
        <table className="table" style={{ marginTop: 8 }}><tbody>{factors.map((f) => (
          <tr key={f.id}><td dir="ltr">{f.friendly_name || f.id.slice(0, 8)}</td><td className="muted">{new Date(f.created_at).toLocaleDateString('en-GB')}</td><td style={{ textAlign: 'end' }}><button className="btn btn-ghost sm" onClick={() => remove(f)} disabled={busy}>{t('إيقاف', 'Remove')}</button></td></tr>
        ))}</tbody></table>
      )}
      {enr && (
        <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
          <p className="muted" style={{ fontSize: 14 }}>{t('1. امسح الرمز بتطبيق المصادقة على جوالك، أو أدخل المفتاح يدوياً. 2. اكتب الرمز المكوّن من ستة أرقام الذي يظهر في التطبيق.', '1. Scan the code with the authenticator app on your phone, or type the key by hand. 2. Enter the six digit code the app shows.')}</p>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <img src={enr.qr} alt={t('رمز QR لتطبيق المصادقة', 'QR code for the authenticator app')} width={168} height={168} style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
            <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
              <small className="muted">{t('المفتاح اليدوي', 'Manual key')}</small>
              <code dir="ltr" style={{ wordBreak: 'break-all', fontSize: 13 }}>{enr.secret}</code>
              <button type="button" className="btn btn-ghost sm" onClick={() => navigator.clipboard.writeText(enr.secret)}>{t('نسخ المفتاح', 'Copy key')}</button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input className="input" style={{ maxWidth: 200, letterSpacing: '.3em', textAlign: 'center' }} dir="ltr" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} onKeyDown={(e) => { if (e.key === 'Enter') verify(); }} />
            <button className="btn btn-mint" onClick={verify} disabled={busy || code.length !== 6}>{busy ? <span className="spin" /> : t('تأكيد', 'Confirm')}</button>
            <button className="btn btn-ghost" onClick={cancel} disabled={busy}>{t('إلغاء', 'Cancel')}</button>
          </div>
        </div>
      )}
      {msg && <p className={msg.ok ? 'ab-msg' : 'err'} style={{ marginTop: 8 }}>{msg.text}</p>}
    </div>
  );
}
