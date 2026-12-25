'use client';
import { useEffect, useRef, useState } from 'react';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';

type F = { id: string; friendly_name?: string };

/** The code step after a correct password (or Google, link, passkey) when the account has an authenticator app. */
export function MfaStep({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { t } = useUI();
  const [factors, setFactors] = useState<F[]>([]); const [fid, setFid] = useState('');
  const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    sb().auth.mfa.listFactors().then(({ data }) => {
      const f = (data?.totp || []) as F[]; setFactors(f); setFid(f[0]?.id || '');
      setTimeout(() => box.current?.focus(), 50);
    }, () => setErr(t('تعذّر تحميل وسيلة التحقق. أعد تحميل الصفحة.', 'Could not load your authenticator. Reload the page.')));
  }, []); // eslint-disable-line

  async function verify() {
    const c = code.replace(/\D/g, '');
    if (c.length !== 6 || !fid || busy) { if (c.length !== 6) setErr(t('أدخل الرمز المكوّن من ستة أرقام.', 'Enter the six digit code.')); return; }
    setBusy(true); setErr('');
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: fid, code: c });
    if (error) {
      setBusy(false); setCode('');
      setErr(/rate|too many/i.test(error.message) ? t('محاولات كثيرة. انتظر دقيقة ثم حاول مجدداً.', 'Too many attempts. Wait a minute.') : t('الرمز غير صحيح أو انتهت مدته. أدخل الرمز الظاهر الآن في التطبيق.', 'Wrong or expired code. Enter the code shown now in the app.'));
      box.current?.focus();
      return;
    }
    onDone();
  }
  async function cancel() { await sb().auth.signOut().catch(() => {}); onCancel(); }

  return (
    <div className="au-mfa">
      {factors.length > 1 && (
        <label className="field">{t('التطبيق', 'Authenticator')}
          <select className="input" value={fid} onChange={(e) => setFid(e.target.value)}>{factors.map((f) => <option key={f.id} value={f.id}>{f.friendly_name || f.id.slice(0, 8)}</option>)}</select>
        </label>
      )}
      <label className="field">{t('رمز التحقق من تطبيق المصادقة', 'Code from your authenticator app')}
        <input ref={box} className="input" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" value={code}
          style={{ letterSpacing: '.4em', textAlign: 'center', fontSize: 22 }}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); setErr(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); verify(); } }} />
      </label>
      {err && <div className="au-err">{err}</div>}
      <button type="button" className="btn btn-mint au-go" onClick={verify} disabled={busy || code.length !== 6}>{busy ? <span className="spin" /> : t('تحقق ودخول', 'Verify and continue')}</button>
      <button type="button" className="au-alt" onClick={cancel}>{t('الدخول بحساب آخر', 'Use another account')}</button>
    </div>
  );
}
