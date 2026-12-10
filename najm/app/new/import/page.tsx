'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { KINDS } from '@/lib/personas';
import '@/components/hub/hub.css';

type Sum = { url: string; title: string; desc: string; pages: number; colors: string[]; logo: string; images: number; menu: string[] };
type Ref = { url: string; name: string; type: string; size: number };

/** Start a project from the owner's current site (a link) or from a design reference (a screenshot or a PDF). */
export default function ImportStart() {
  const { t } = useUI(); const router = useRouter();
  const [mode, setMode] = useState<'link' | 'design'>('link');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<{ brief: string; kind: string; summary: Sum } | null>(null);
  const [kind, setKind] = useState('website');
  const [desc, setDesc] = useState('');
  const [refs, setRefs] = useState<Ref[]>([]);
  const [up, setUp] = useState(false);

  useEffect(() => {
    sb().auth.getUser().then(({ data }) => { if (!data.user) router.replace('/signup?next=/new/import'); });
    const q = new URLSearchParams(location.search).get('mode'); if (q === 'design') setMode('design');
  }, [router]);

  async function read() {
    if (!url.trim() || busy) return;
    setBusy(true); setErr(''); setRes(null);
    const r = await fetch('/api/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) {
      setErr(j.error === 'ROBOTS' ? t('ملف robots.txt في هذا الموقع يمنع قراءة هذه الصفحة آلياً، فلن يقرأها نجم. صِف موقعك بكلماتك أو ارفع صورة منه.', 'This site’s robots.txt does not allow automated reading of this page, so Najm will not read it. Describe your site or upload a screenshot instead.')
        : j.error === 'BAD_URL' ? t('اكتب رابط موقع صحيحاً، مثل example.com', 'Enter a valid site address, like example.com')
        : j.error === 'AUTH' ? t('سجّل الدخول أولاً.', 'Sign in first.')
        : t('تعذّر فتح هذا الموقع الآن. تأكد من الرابط وحاول مرة أخرى.', 'Could not open this site now. Check the address and try again.'));
      return;
    }
    setRes(j); setKind(j.kind || 'website');
  }

  async function upload(f?: File) {
    if (!f || up) return; setErr('');
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) && f.type !== 'application/pdf') { setErr(t('اختر صورة PNG أو JPG أو WebP، أو ملف PDF.', 'Choose a PNG, JPG or WebP image, or a PDF.')); return; }
    if (f.size > 15 * 1024 * 1024) { setErr(t('الملف أكبر من 15 ميغابايت.', 'The file is larger than 15 MB.')); return; }
    if (refs.length >= 3) { setErr(t('ثلاثة ملفات على الأكثر.', 'Three files at most.')); return; }
    setUp(true);
    try {
      const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.name }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const { error } = await sb().storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, f, { contentType: f.type });
      if (error) throw new Error(error.message);
      setRefs((x) => [...x, { url: j.publicUrl, name: f.name.slice(0, 100), type: f.type, size: f.size }]);
    } catch { setErr(t('تعذّر رفع الملف. حاول مرة أخرى.', 'Could not upload the file. Try again.')); }
    setUp(false);
  }

  function start(prompt: string, name: string, refsToKeep: Ref[]) {
    localStorage.setItem('najm-pending', JSON.stringify({ prompt, kind, mode: 'build', name, refs: refsToKeep }));
    router.push('/new');
  }
  function startFromLink() {
    if (!res) return;
    const extra = desc.trim() ? `\n\nملاحظات صاحب النشاط: ${desc.trim()}` : '';
    start(res.brief + extra, res.summary.title.split(/[|\-–]/)[0].trim(), refs);
  }
  function startFromDesign() {
    if (!refs.length) return;
    const p = `ابنِ موقعاً جديداً يتبع روح التصميم في المرفقات (الألوان، الخطوط، ترتيب الأقسام، الأسلوب)، مع تحسينه وجعله متجاوباً مع الجوال. لا تنسخ الصورة كما هي، بل أعد بناء التصميم بعناصر حقيقية قابلة للتعديل.${desc.trim() ? `\n\nعن النشاط: ${desc.trim()}` : ''}`;
    start(p, desc.trim().split(/[،,.\n]/)[0].slice(0, 40), refs);
  }

  return (
    <>
      <Header minimal />
      <main className="wrap im-wrap">
        <div className="dash-head"><div><span className="eyebrow">{t('مشروع جديد', 'New project')}</span><h1>{t('ابدأ من موقعك الحالي', 'Start from my current site')}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{t('يقرأ نجم موقعك أو تصميمك، ثم يبني نسخة جديدة أفضل منه داخل نجم تستطيع تعديلها بالمحادثة.', 'Najm reads your site or design, then builds a new, better version inside Najm that you can edit by chat.')}</p></div></div>
        <div className="kinds" style={{ marginBottom: 16 }}>
          <button className={'kind' + (mode === 'link' ? ' on' : '')} onClick={() => setMode('link')}>{t('رابط موقعي', 'My site link')}</button>
          <button className={'kind' + (mode === 'design' ? ' on' : '')} onClick={() => setMode('design')}>{t('صورة أو PDF لتصميم', 'Design image or PDF')}</button>
        </div>

        {mode === 'link' && (
          <div className="card im-card">
            <form className="dm-find" onSubmit={(e) => { e.preventDefault(); read(); }}>
              <input className="input" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="example.com" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
              <button className="btn btn-dark" disabled={busy || !url.trim()}>{busy ? t('جارٍ القراءة…', 'Reading…') : t('اقرأ الموقع', 'Read the site')}</button>
            </form>
            <small className="muted">{t('يقرأ نجم الصفحة التي تكتب رابطها وحتى خمس صفحات داخلية من الموقع نفسه، ويلتزم بملف robots.txt. لا يُنسخ كود الموقع الأصلي، بل يُعاد بناؤه من محتواه وهويته.', 'Najm reads the page you enter and up to five internal pages of the same site, and respects robots.txt. The original code is not copied: the site is rebuilt from its content and identity.')}</small>
            {res && (
              <div className="im-sum">
                <div className="im-row">{res.summary.logo && <img src={res.summary.logo} alt="" className="im-logo" />}<div><b dir="auto">{res.summary.title || res.summary.url}</b><small className="muted" dir="ltr">{res.summary.url}</small></div></div>
                {res.summary.desc && <p className="muted" dir="auto" style={{ margin: 0 }}>{res.summary.desc}</p>}
                <ul className="im-facts">
                  <li>{t('صفحات قُرئت', 'Pages read')}: <b>{res.summary.pages}</b></li>
                  <li>{t('صور وُجدت', 'Photos found')}: <b>{res.summary.images}</b></li>
                  {res.summary.colors.length > 0 && <li>{t('الألوان', 'Colours')}: <span className="im-sw">{res.summary.colors.map((c) => <i key={c} style={{ background: c }} title={c} />)}</span></li>}
                  {res.summary.menu.length > 0 && <li dir="auto">{t('القائمة', 'Menu')}: {res.summary.menu.join('، ')}</li>}
                </ul>
                <div className="kinds">{KINDS.filter((k) => k.id !== 'system' && k.id !== 'app').map((k) => <button key={k.id} className={'kind' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>
                <textarea className="input" dir="auto" style={{ height: 'auto', minHeight: 80, padding: 12 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('اختياري: ما الذي تريد تغييره أو إضافته؟ مثال: أضف قسماً للحجز، وغيّر الألوان إلى الأزرق', 'Optional: what should change or be added? e.g. add a booking section, switch to blue')} />
                <button className="btn btn-mint" onClick={startFromLink}>{t('ابنِ النسخة الجديدة', 'Build the new version')}</button>
              </div>
            )}
          </div>
        )}

        {mode === 'design' && (
          <div className="card im-card">
            <p className="muted" style={{ margin: 0 }}>{t('ارفع صورة لتصميم يعجبك أو لقطة شاشة من موقعك، أو ملف PDF. يتبع نجم روح التصميم ويبنيه بعناصر حقيقية قابلة للتعديل.', 'Upload a design you like, a screenshot of your site, or a PDF. Najm follows the design and builds it with real, editable elements.')}</p>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t('من Figma: الاستيراد المباشر يحتاج رمز وصول خاصاً بحسابك في Figma، لذلك صدّر الإطار صورة PNG أو ملف PDF من Figma ثم ارفعه هنا.', 'From Figma: a direct import needs an access token for your own Figma account, so export the frame as PNG or PDF from Figma and upload it here.')}</p>
            <label className="btn btn-ghost" style={{ alignSelf: 'flex-start' }}>{up ? t('جارٍ الرفع…', 'Uploading…') : t('اختر صورة أو PDF', 'Choose an image or PDF')}<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {refs.length > 0 && <ul className="dm-list">{refs.map((r, i) => <li key={r.url}><b dir="ltr">{r.name}</b><button className="btn btn-ghost sm" onClick={() => setRefs((x) => x.filter((_, k) => k !== i))}>{t('إزالة', 'Remove')}</button></li>)}</ul>}
            <div className="kinds">{KINDS.filter((k) => k.id !== 'system').map((k) => <button key={k.id} className={'kind' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>
            <textarea className="input" dir="auto" style={{ height: 'auto', minHeight: 80, padding: 12 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('عن نشاطك: الاسم، ما تقدمه، المدينة، رقم واتساب', 'About your business: name, what you offer, city, WhatsApp number')} />
            <button className="btn btn-mint" style={{ alignSelf: 'flex-start' }} disabled={!refs.length || up} onClick={startFromDesign}>{t('ابنِ من هذا التصميم', 'Build from this design')}</button>
          </div>
        )}
        {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}
        <p className="muted" style={{ marginTop: 18, fontSize: 14 }}><Link href="/">{t('أو صِف مشروعك بجملة من الصفحة الرئيسية', 'Or describe your project in a sentence on the home page')}</Link></p>
      </main>
    </>
  );
}
