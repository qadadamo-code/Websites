'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { SiteHeader, SiteFooter, PageHero } from '@/components/SiteChrome';
import { useUI } from '@/components/providers';

const REASONS: [string, string, string][] = [
  ['phishing', 'تصيّد: يطلب كلمات مرور أو بيانات بنكية بانتحال جهة أخرى', 'Phishing: asks for passwords or bank details while posing as someone else'],
  ['scam', 'احتيال أو بيع وهمي', 'Scam or fake selling'],
  ['malware', 'برامج ضارة أو تنزيلات خطرة', 'Malware or harmful downloads'],
  ['impersonation', 'انتحال شخصية أو علامة تجارية', 'Impersonating a person or brand'],
  ['copyright', 'استخدام محتوى أملكه دون إذن', 'Using content I own without permission'],
  ['illegal', 'محتوى أو نشاط مخالف للقانون', 'Illegal content or activity'],
  ['adult', 'محتوى للبالغين', 'Adult content'],
  ['spam', 'رسائل مزعجة أو إعلانات مضللة', 'Spam or misleading ads'],
  ['other', 'سبب آخر', 'Something else'],
];

function Form() {
  const { t } = useUI();
  const q = useSearchParams();
  const [f, setF] = useState({ site: q.get('site') || '', reason: '', details: '', email: '', company: '' });
  const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [err, setErr] = useState('');
  async function send(e: React.FormEvent) {
    e.preventDefault(); if (busy) return;
    setBusy(true); setErr('');
    const r = await fetch('/api/abuse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r && r.ok) { setDone(true); return; }
    const c = j?.error;
    setErr(c === 'SITE' ? t('لم نجد موقعاً منشوراً بنجم بهذا العنوان. انسخ العنوان كما يظهر في المتصفح.', 'We could not find a Najm site at that address. Copy the address as the browser shows it.')
      : c === 'DETAILS' ? t('اكتب ما رأيته في الموقع في سطر أو سطرين على الأقل.', 'Describe what you saw on the site in a line or two at least.')
      : c === 'BAD_EMAIL' ? t('البريد غير صحيح، أو اتركه فارغاً.', 'The email is not valid, or leave it empty.')
      : c === 'RATE' ? t('أرسلت بلاغات كثيرة اليوم. حاول غداً، أو راسل الدعم.', 'You sent many reports today. Try tomorrow, or contact support.')
      : t('تعذّر الإرسال الآن. حاول بعد قليل.', 'Could not send right now. Try again shortly.'));
  }
  if (done) return <div className="card" style={{ padding: 24, textAlign: 'center' }}><h3 style={{ marginTop: 0 }}>{t('وصلنا بلاغك، شكراً لك', 'We received your report, thank you')}</h3><p className="muted">{t('يراجعه فريق نجم، وإن خالف الموقع شروط الاستخدام نوقف نشره. إن تركت بريدك قد نتواصل معك لسؤال.', 'The Najm team reviews it, and if the site breaks the terms of use we take it offline. If you left your email we may contact you with a question.')}</p></div>;
  return (
    <form className="card" onSubmit={send} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><b>{t('عنوان الموقع', 'Site address')}</b>
        <input className="input" dir="ltr" required value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })} placeholder="https://…" maxLength={500} /></label>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}><legend style={{ fontWeight: 700, marginBottom: 6 }}>{t('سبب البلاغ', 'Reason')}</legend>
        {REASONS.map(([k, ar, en]) => <label key={k} style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="radio" name="reason" required checked={f.reason === k} onChange={() => setF({ ...f, reason: k })} />{t(ar, en)}</label>)}</fieldset>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><b>{t('ماذا رأيت؟', 'What did you see?')}</b>
        <textarea className="input" rows={5} required minLength={10} maxLength={2000} dir="auto" value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} placeholder={t('مثل: الصفحة تطلب رقم البطاقة باسم بنك معروف.', 'For example: the page asks for card numbers in the name of a known bank.')} /></label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><b>{t('بريدك (اختياري)', 'Your email (optional)')}</b>
        <input className="input" dir="ltr" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} maxLength={200} /></label>
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
      {err && <div className="err" role="alert">{err}</div>}
      <button className="btn btn-dark" disabled={busy}>{busy ? t('جارٍ الإرسال…', 'Sending…') : t('أرسل البلاغ', 'Send report')}</button>
      <small className="muted">{t('لا ترسل كلمات مرور أو أرقام بطاقات في البلاغ. في حالة خطر عاجل تواصل مع الجهات المختصة في بلدك.', 'Do not include passwords or card numbers in the report. If someone is in urgent danger, contact the authorities in your country.')}</small>
    </form>
  );
}

export default function Report() {
  const { t } = useUI();
  return (
    <div className="site pg">
      <SiteHeader />
      <main>
        <PageHero pill={t('الإبلاغ', 'Report')} title={t('الإبلاغ عن موقع مصنوع بنجم', 'Report a site made with Najm')} sub={t('إن رأيت موقعاً مصنوعاً بنجم يحتال أو ينتحل جهة أخرى أو ينشر محتوى مخالفاً، أخبرنا هنا.', 'If a site made with Najm is scamming, posing as someone else or publishing harmful content, tell us here.')} />
        <section className="sx" style={{ maxWidth: 640, margin: '0 auto', padding: '24px 16px 64px' }}>
          <Suspense fallback={null}><Form /></Suspense>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
