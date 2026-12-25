'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type Key = { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null };

/** Account tab: developer API keys. A new key is shown once; only its hash is kept. */
export function DevKeys() {
  const { t } = useUI();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<Key[]>([]);
  const [name, setName] = useState(''); const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null); const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    const { data, error } = await sb().rpc('najm_api_keys_list');
    if (error) { setAllowed(false); setMsg({ ok: false, text: t('واجهة المطورين غير متاحة حالياً.', 'The developer API is not available yet.') }); return; }
    const d = (data || {}) as { allowed?: boolean; keys?: Key[] };
    setAllowed(!!d.allowed); setKeys(d.keys || []);
  }
  useEffect(() => { load(); }, []); // eslint-disable-line

  async function create() {
    if (busy) return;
    setBusy(true); setMsg(null); setFresh(null); setCopied(false);
    const { data, error } = await sb().rpc('najm_api_key_create', { p_name: name.trim() || t('مفتاح', 'Key') });
    setBusy(false);
    if (error) {
      const m = error.message || '';
      setMsg({ ok: false, text: m.includes('PLAN') ? t('واجهة المطورين متاحة في باقتي «احترافي» و«أعمال».', 'The API is available on the Pro and Business plans.') : m.includes('TOO_MANY') ? t('لديك عشرة مفاتيح فعّالة. ألغِ مفتاحاً قديماً أولاً.', 'You have ten active keys. Revoke an old one first.') : m.includes('NAME') ? t('اكتب اسماً أقصر للمفتاح.', 'Use a shorter key name.') : t('تعذّر إنشاء المفتاح الآن.', 'Could not create the key right now.') });
      return;
    }
    setFresh((data as { key: string }).key); setName(''); load();
  }
  async function revoke(k: Key) {
    if (!window.confirm(t(`إلغاء المفتاح «${k.name}»؟ ستتوقف كل الطلبات التي تستخدمه فوراً.`, `Revoke the key "${k.name}"? Every request using it stops at once.`))) return;
    const { error } = await sb().rpc('najm_api_key_revoke', { p_id: k.id });
    setMsg(error ? { ok: false, text: t('تعذّر إلغاء المفتاح.', 'Could not revoke the key.') } : { ok: true, text: t('أُلغي المفتاح.', 'Key revoked.') });
    load();
  }

  return (
    <div className="card acc-card">
      <span className="eyebrow">{t('المطورون', 'Developers')}</span>
      <h2>{t('مفاتيح واجهة نجم البرمجية', 'Najm API keys')}</h2>
      <p className="muted">{t('اربط نجم بأنظمتك: اقرأ مشاريعك وطلبات مواقعك المنشورة من برنامجك أو من أدوات الأتمتة. كل مفتاح يمنح قراءة بيانات حسابك فقط، فاحفظه كما تحفظ كلمة المرور.', 'Connect Najm to your systems: read your projects and the orders of your published sites from your own code or automation tools. Each key reads your account data only, so keep it as safe as a password.')}</p>
      <p style={{ marginTop: 6 }}><Link href="/developers" className="ab-link">{t('دليل الواجهة البرمجية مع أمثلة', 'API guide with examples')}</Link></p>

      {allowed === false && !msg && <p className="muted" style={{ marginTop: 14 }}>{t('واجهة المطورين متاحة في باقتي «احترافي» و«أعمال».', 'The API is available on the Pro and Business plans.')} <Link href="/billing" className="ab-link">{t('ترقية الباقة', 'Upgrade')}</Link></p>}

      {allowed && (
        <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); create(); }}>
          <input className="input" style={{ maxWidth: 320 }} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('اسم المفتاح، مثل: نظام المخزون', 'Key name, e.g. Inventory system')} />
          <button className="btn btn-mint" disabled={busy}>{busy ? <span className="spin" /> : t('إنشاء مفتاح', 'Create key')}</button>
        </form>
      )}

      {fresh && (
        <div className="card" style={{ marginTop: 14, padding: 18 }}>
          <b>{t('انسخ المفتاح الآن. لن يظهر مرة أخرى.', 'Copy the key now. It will not be shown again.')}</b>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <input className="input" dir="ltr" readOnly value={fresh} style={{ flex: 1, minWidth: 260, fontFamily: 'ui-monospace,monospace', fontSize: 13 }} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn btn-ghost" onClick={() => { navigator.clipboard.writeText(fresh); setCopied(true); }}>{copied ? t('نُسخ', 'Copied') : t('نسخ', 'Copy')}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setFresh(null)}>{t('تم', 'Done')}</button>
          </div>
        </div>
      )}

      {msg && <p className={msg.ok ? 'ab-msg' : 'err'} style={{ marginTop: 10 }}>{msg.text}</p>}

      {keys.length > 0 && (
        <table className="table" style={{ marginTop: 18 }}>
          <thead><tr><th>{t('الاسم', 'Name')}</th><th>{t('المفتاح', 'Key')}</th><th>{t('أُنشئ', 'Created')}</th><th>{t('آخر استخدام', 'Last used')}</th><th /></tr></thead>
          <tbody>{keys.map((k) => (
            <tr key={k.id} style={k.revoked_at ? { opacity: 0.55 } : undefined}>
              <td>{k.name}</td>
              <td dir="ltr"><code>{k.prefix}…</code></td>
              <td>{new Date(k.created_at).toLocaleDateString('en-GB')}</td>
              <td>{k.last_used_at ? new Date(k.last_used_at).toLocaleString('en-GB') : t('لم يُستخدم', 'Never')}</td>
              <td style={{ textAlign: 'end' }}>{k.revoked_at ? <span className="pill rejected">{t('ملغى', 'Revoked')}</span> : <button className="btn btn-ghost sm" onClick={() => revoke(k)}>{t('إلغاء', 'Revoke')}</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
