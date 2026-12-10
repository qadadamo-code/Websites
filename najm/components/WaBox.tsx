'use client';
import { useEffect, useState } from 'react';
import { useUI } from './providers';
import { sb } from '@/lib/supabase/client';
import { WaOtp, type OtpCfg } from './WaOtp';

/** Account page: shows the WhatsApp number active on the account, or lets the user activate one. */
export function WaBox({ phone }: { phone?: string }) {
  const { t } = useUI();
  const [cfg, setCfg] = useState<OtpCfg | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const load = async () => { const { data } = await sb().from('najm_phone').select('phone').maybeSingle(); setActive((data as { phone?: string } | null)?.phone || null); };
  useEffect(() => { load(); fetch('/api/otp').then((r) => r.json()).then((c) => setCfg({ send: !!c.send, tap: !!c.tap, login: !!c.login }), () => {}); }, []);
  if (!active && !(cfg?.send || cfg?.tap)) return null;
  return (
    <div className="au-pk" style={{ marginTop: 14 }}>
      <div className="au-pk-row">
        <span>{active ? <>{t('رقم واتساب المفعّل:', 'Active WhatsApp number:')} <b dir="ltr">+{active}</b></> : t('فعّل رقمك على واتساب لحماية حسابك والدخول به لاحقاً.', 'Activate your WhatsApp number to protect your account and sign in with it.')}</span>
        {(cfg?.send || cfg?.tap) && !open && <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>{active ? t('تغيير الرقم', 'Change number') : t('تفعيل', 'Activate')}</button>}
      </div>
      {open && cfg && <div style={{ maxWidth: 420 }}><WaOtp purpose="verify" cfg={cfg} phone={active ? '' : phone} onDone={() => { setOpen(false); load(); }} /></div>}
    </div>
  );
}
