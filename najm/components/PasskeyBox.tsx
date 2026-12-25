'use client';
import { useState } from 'react';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';

type PK = { registerPasskey?: () => Promise<{ error: { message: string } | null }> };

/** Lets a signed-in user turn on fingerprint / Face ID sign-in for this device. */
export function PasskeyBox() {
  const { t } = useUI();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const supported = typeof window !== 'undefined' && !!window.PublicKeyCredential;
  const add = async () => {
    setBusy(true); setMsg('');
    try {
      const a = sb().auth as unknown as PK;
      if (!a.registerPasskey) throw new Error('UNSUPPORTED');
      const { error } = await a.registerPasskey();
      if (error) throw error;
      localStorage.setItem('najm-passkey', '1');
      setMsg(t('تم. يمكنك الدخول ببصمتك أو بوجهك من المرة القادمة.', 'Done! Next time you can sign in with your fingerprint or Face ID.'));
    } catch (e) {
      const m = String((e as Error)?.message || e);
      setMsg(/cancel|abort|NotAllowed/i.test(m) ? t('أُلغيت العملية.', 'Cancelled.') : t('الدخول بمفتاح المرور غير مفعّل بعد.', 'Passkey sign-in is being enabled, coming soon.'));
    } finally { setBusy(false); }
  };
  if (!supported) return null;
  return (
    <div className="au-pk" style={{ marginTop: 14 }}>
      <div className="au-pk-row"><span>{t('مفتاح المرور (البصمة أو الوجه) على هذا الجهاز', 'Fingerprint / Face ID on this device')}</span><button className="btn btn-ghost" onClick={add} disabled={busy}>{busy ? <span className="spin" /> : t('تفعيل', 'Turn on')}</button></div>
      {msg && <p className="ab-msg">{msg}</p>}
    </div>
  );
}
