'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { KINDS } from '@/lib/personas';
import '@/components/hub/hub.css';
import { LogoMotionPicker } from '@/components/LogoMotionPicker';
import { motionBrief } from '@/lib/logoMotion';
import { CATEGORIES } from '@/lib/categories';

type Sum = { url: string; title: string; desc: string; pages: number; colors: string[]; logo: string; images: number; menu: string[] };
type Ref = { url: string; name: string; type: string; size: number };
type SProfile = { platform: string; url: string; status: 'ok' | 'partial' | 'needs_key' | 'unsupported' | 'blocked' | 'failed'; name: string; bio: string; avatar: boolean; followers: number; posts: number };
type SRes = { brief: string; logo: string; cover: string; photos: string[]; kind: string; keys: { meta: boolean; instagram: boolean; youtube: boolean };
  brand: { name: string; tagline: string; summary: string; category: string; colors: string[]; accent: string; style: string; motions: string[]; why: string }; profiles: SProfile[] };
const PNAME: Record<string, [string, string]> = { instagram: ['إنستغرام', 'Instagram'], facebook: ['فيسبوك', 'Facebook'], tiktok: ['تيك توك', 'TikTok'], youtube: ['يوتيوب', 'YouTube'], x: ['إكس', 'X'], linkedin: ['لينكدإن', 'LinkedIn'], telegram: ['تيليجرام', 'Telegram'], snapchat: ['سناب شات', 'Snapchat'], threads: ['ثريدز', 'Threads'], pinterest: ['بنترست', 'Pinterest'], behance: ['بيهانس', 'Behance'], linktree: ['لينكتري', 'Linktree'], whatsapp: ['واتساب', 'WhatsApp'], website: ['موقع', 'Website'] };

/** Start a project from the owner's current site (a link) or from a design reference (a screenshot or a PDF). */
export default function ImportStart() {
  const { t } = useUI(); const router = useRouter();
  const [mode, setMode] = useState<'link' | 'social' | 'design' | 'figma'>('link');
  const [links, setLinks] = useState<string[]>(['', '']);
  const [sres, setSres] = useState<SRes | null>(null);
  const [motion, setMotion] = useState('');
  const [accent, setAccent] = useState('');
  const [fig, setFig] = useState({ url: '', token: '' });
  const [figRes, setFigRes] = useState<{ brief: string; image: string; summary: { file: string; frame: string; size: string; colors: string[]; fonts: string[]; sections: number; texts: number } } | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<{ brief: string; briefFresh?: string; briefLike?: string; kind: string; summary: Sum } | null>(null);
  const [own, setOwn] = useState<'' | 'yes' | 'no'>('');
  const [keep, setKeep] = useState<'' | 'same' | 'new'>('');
  const [bizName, setBizName] = useState('');
  const [kind, setKind] = useState('website');
  const [desc, setDesc] = useState('');
  const [refs, setRefs] = useState<Ref[]>([]);
  const [up, setUp] = useState(false);

  useEffect(() => {
    sb().auth.getUser().then(({ data }) => { if (!data.user) router.replace('/signup?next=/new/import'); });
    const q = new URLSearchParams(location.search).get('mode'); if (q === 'design') setMode('design'); if (q === 'figma') setMode('figma'); if (q === 'social') setMode('social');
  }, [router]);

  async function read() {
    if (!url.trim() || busy) return;
    setBusy(true); setErr(''); setRes(null); setOwn(''); setKeep('');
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

  async function readSocial(logo?: string) {
    const list = links.map((x) => x.trim()).filter(Boolean);
    if ((!list.length && !logo) || busy) return;
    setBusy(true); setErr('');
    const r = await fetch('/api/import/social', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ links: list, logo }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (!r || !r.ok) {
      setErr(j.error === 'BAD_URL' ? t('اكتب رابط حساب صحيحاً، مثل instagram.com/اسم_الحساب', 'Enter a valid account link, like instagram.com/yourname')
        : j.error === 'RATE' ? t('قراءات كثيرة خلال ساعة. حاول بعد قليل.', 'Too many reads this hour. Try again shortly.')
        : j.error === 'AUTH' ? t('سجّل الدخول أولاً.', 'Sign in first.')
        : t('تعذّرت قراءة الحسابات الآن. حاول مرة أخرى.', 'Could not read the accounts now. Try again.'));
      return;
    }
    const res = j as SRes;
    setSres(res); setKind(res.kind || 'website'); setAccent(res.brand.accent || res.brand.colors[0] || '');
    setMotion(res.logo ? (res.brand.motions[0] || 'rise') : '');
  }
  async function uploadLogo(f?: File) {
    if (!f || up) return; setErr('');
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { setErr(t('اختر صورة الشعار بصيغة PNG أو JPG أو WebP.', 'Choose the logo as PNG, JPG or WebP.')); return; }
    if (f.size > 6 * 1024 * 1024) { setErr(t('الصورة أكبر من 6 ميغابايت.', 'The image is larger than 6 MB.')); return; }
    setUp(true);
    try {
      const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.name }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error);
      const { error } = await sb().storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, f, { contentType: f.type });
      if (error) throw new Error(error.message);
      setUp(false); await readSocial(j.publicUrl); return;
    } catch { setErr(t('تعذّر رفع الشعار. حاول مرة أخرى.', 'Could not upload the logo. Try again.')); }
    setUp(false);
  }
  function startFromSocial() {
    if (!sres) return;
    const b = sres.brand;
    const parts = [sres.brief];
    if (accent) parts.push(`اللون المميز للهوية: ${accent}`);
    if (motion && sres.logo) parts.push(motionBrief(motion, sres.logo, b.name || 'logo', accent || b.accent));
    if (desc.trim()) parts.push(`ملاحظات صاحب النشاط: ${desc.trim()}`);
    start(parts.join('\n\n'), (b.name || '').slice(0, 40), sres.logo ? [{ url: sres.logo, name: 'logo', type: 'image/png', size: 0 }] : []);
  }

  async function readFigma() {
    if (!fig.url.trim() || !fig.token.trim() || busy) return;
    setBusy(true); setErr(''); setFigRes(null);
    const r = await fetch('/api/figma', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fig) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    // the token was needed for this one read only, so it leaves the page as soon as the read is done
    setFig((x) => ({ ...x, token: '' }));
    if (!r || !r.ok) {
      setErr(j.error === 'BAD_URL' ? t('الصق رابط ملف أو إطار من Figma، مثل figma.com/design/…', 'Paste a link to a Figma file or frame, like figma.com/design/…')
        : j.error === 'TOKEN' ? t('رمز الوصول غير صحيح أو لا يملك إذن قراءة هذا الملف.', 'The access token is wrong or cannot read this file.')
        : j.error === 'NOT_FOUND' ? t('لم أجد هذا الملف أو الإطار. تأكد من الرابط ومن أن حسابك يستطيع فتحه.', 'Could not find this file or frame. Check the link and that your account can open it.')
        : j.error === 'NO_FRAME' ? t('لم أجد إطاراً في هذا الملف. انسخ رابط الإطار نفسه من Figma (Copy link to selection).', 'No frame found. Copy the frame’s own link in Figma (Copy link to selection).')
        : j.error === 'RATE' ? t('طلبات كثيرة. حاول بعد قليل.', 'Too many requests. Try again shortly.')
        : t('تعذّرت قراءة التصميم الآن. حاول مرة أخرى.', 'Could not read the design now. Try again.'));
      return;
    }
    setFigRes(j);
  }
  function startFromFigma() {
    if (!figRes) return;
    const extra = desc.trim() ? `\n\nعن النشاط: ${desc.trim()}` : '';
    start(figRes.brief + extra, (figRes.summary.file || figRes.summary.frame).slice(0, 40), figRes.image ? [{ url: figRes.image, name: 'figma.png', type: 'image/png', size: 0 }] : []);
  }
  function start(prompt: string, name: string, refsToKeep: Ref[]) {
    localStorage.setItem('najm-pending', JSON.stringify({ prompt, kind, mode: 'build', name, refs: refsToKeep }));
    router.push('/new');
  }
  function startFromLink() {
    if (!res || !own) return;
    if (own === 'no') {
      if (!bizName.trim() || desc.trim().length < 10) return;
      start((res.briefLike || '') + `\n\nعن نشاطي: الاسم «${bizName.trim()}». ${desc.trim()}`, bizName.trim().slice(0, 40), refs);
      return;
    }
    if (!keep) return;
    const extra = desc.trim() ? `\n\nملاحظات صاحب النشاط: ${desc.trim()}` : '';
    start((keep === 'new' ? res.briefFresh || res.brief : res.brief) + extra, res.summary.title.split(/[|\-–]/)[0].trim(), refs);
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
        <div className="dash-head"><div><span className="eyebrow">{t('مشروع جديد', 'New project')}</span><h1>{t('ابدأ من موقع قائم', 'Start from an existing site')}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{t('يقرأ نجم موقعك أو تصميمك، ثم يبني نسخة جديدة أفضل منه داخل نجم تستطيع تعديلها بالمحادثة.', 'Najm reads your site or design, then builds a new, better version inside Najm that you can edit by chat.')}</p></div></div>
        <div className="kinds" style={{ marginBottom: 16 }}>
          <button className={'kind' + (mode === 'link' ? ' on' : '')} onClick={() => setMode('link')}>{t('رابط موقع', 'A site link')}</button>
          <button className={'kind' + (mode === 'social' ? ' on' : '')} onClick={() => setMode('social')}>{t('حساباتي على السوشيال ميديا', 'My social accounts')}</button>
          <button className={'kind' + (mode === 'design' ? ' on' : '')} onClick={() => setMode('design')}>{t('صورة أو PDF لتصميم', 'Design image or PDF')}</button>
          <button className={'kind' + (mode === 'figma' ? ' on' : '')} onClick={() => setMode('figma')}>{t('من Figma مباشرة', 'Straight from Figma')}</button>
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
                <div className="im-own">
                  <b>{t('هل أنت مالك هذا الموقع؟', 'Do you own this site?')}</b>
                  <div className="kinds">
                    <button className={'kind' + (own === 'yes' ? ' on' : '')} onClick={() => setOwn('yes')}>{t('نعم، هذا موقعي', 'Yes, it is mine')}</button>
                    <button className={'kind' + (own === 'no' ? ' on' : '')} onClick={() => setOwn('no')}>{t('لا، أريد موقعاً بأسلوب قريب منه', 'No, I want a site in a similar style')}</button>
                  </div>
                </div>
                {own === 'yes' && (
                  <div className="im-own">
                    <b>{t('ماذا نستخدم في النسخة الجديدة؟', 'What should the new version use?')}</b>
                    <div className="kinds">
                      <button className={'kind' + (keep === 'same' ? ' on' : '')} onClick={() => setKeep('same')}>{t('صوري ومحتواي نفسه', 'My own photos and content')}</button>
                      <button className={'kind' + (keep === 'new' ? ' on' : '')} onClick={() => setKeep('new')}>{t('صور ومحتوى جديد', 'New photos and content')}</button>
                    </div>
                    <small className="muted">{keep === 'new' ? t('يبقى اسمك وشعارك وألوانك وبياناتك، ويكتب نجم نصوصاً جديدة ويضع صوراً جديدة.', 'Your name, logo, colours and facts stay; Najm writes new texts and adds new images.') : t('يستخدم نجم صورك وبياناتك الحقيقية، ويحسّن الصياغة والتصميم.', 'Najm uses your real photos and facts, and improves the wording and design.')}</small>
                  </div>
                )}
                {own === 'no' && (
                  <div className="im-own">
                    <small className="muted">{t('سيأخذ نجم من هذا الموقع روح التصميم وترتيب الأقسام فقط. لن ينسخ اسمه ولا شعاره ولا صوره ولا نصوصه ولا عملاءه ولا أرقامه، لأنها ملك لصاحبه.', 'Najm takes only the feel of the design and the order of sections. It will not copy its name, logo, photos, texts, clients or numbers, because they belong to its owner.')}</small>
                    <input className="input" dir="auto" value={bizName} onChange={(e) => setBizName(e.target.value)} placeholder={t('اسم نشاطك', 'Your business name')} maxLength={60} />
                  </div>
                )}
                {own && <div className="kinds">{KINDS.filter((k) => k.id !== 'system' && k.id !== 'app').map((k) => <button key={k.id} className={'kind' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>}
                {own && <textarea className="input" dir="auto" style={{ height: 'auto', minHeight: 80, padding: 12 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={own === 'no' ? t('عرّفنا بنشاطك: ماذا تقدم، خدماتك، المدينة، رقم واتساب', 'Tell us about your business: what you offer, services, city, WhatsApp number') : t('اختياري: ما الذي تريد تغييره أو إضافته؟ مثال: أضف قسماً للحجز، وغيّر الألوان إلى الأزرق', 'Optional: what should change or be added? e.g. add a booking section, switch the colours to blue')} />}
                {own && <button className="btn btn-mint" onClick={startFromLink} disabled={own === 'no' ? !bizName.trim() || desc.trim().length < 10 : !keep}>{own === 'no' ? t('ابنِ موقعي بهذا الأسلوب', 'Build my site in this style') : t('ابنِ النسخة الجديدة', 'Build the new version')}</button>}

              </div>
            )}
          </div>
        )}

        {mode === 'social' && (
          <div className="card im-card">
            <p className="muted" style={{ margin: 0 }}>{t('أضف روابط حساباتك (إنستغرام، فيسبوك، تيك توك، يوتيوب، تيليجرام، لينكتري…). يقرأ نجم الشعار والاسم والنبذة وبيانات التواصل وبعض الصور، ثم يحلل الذكاء الاصطناعي الشعار ويقترح الألوان وحركة للشعار تختار منها.', 'Add your account links (Instagram, Facebook, TikTok, YouTube, Telegram, Linktree…). Najm reads the logo, name, bio, contact details and some photos, then AI reads the logo and suggests colours and a logo animation for you to pick.')}</p>
            <div className="sc-list">
              {links.map((v, i) => (
                <div key={i} className="sc-row">
                  <input className="input" dir="ltr" value={v} onChange={(e) => setLinks((x) => x.map((y, k) => (k === i ? e.target.value : y)))} placeholder={['instagram.com/…', 'facebook.com/…', 'tiktok.com/@…', 'youtube.com/@…', 't.me/…', 'linktr.ee/…'][i] || 'https://…'} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
                  {links.length > 1 && <button className="btn btn-ghost sm" onClick={() => setLinks((x) => x.filter((_, k) => k !== i))} aria-label={t('حذف الرابط', 'Remove link')}>×</button>}
                </div>
              ))}
              <div className="sc-row">
                {links.length < 6 && <button className="btn btn-ghost sm" onClick={() => setLinks((x) => [...x, ''])}>{t('+ رابط آخر', '+ Another link')}</button>}
                <button className="btn btn-dark" disabled={busy || up || !links.some((x) => x.trim())} onClick={() => readSocial()}>{busy ? t('جارٍ القراءة والتحليل…', 'Reading and analysing…') : t('اقرأ حساباتي', 'Read my accounts')}</button>
              </div>
            </div>
            <small className="muted">{t('يقرأ نجم الصفحات العامة فقط وبالطريقة التي تسمح بها كل منصة. إنستغرام وفيسبوك تُقرأ عبر واجهة Meta الرسمية للحسابات التجارية، وإكس ولينكدإن لا تسمحان بالقراءة الآلية، فارفع الشعار واكتب النبذة بنفسك.', 'Najm reads public pages only, in the way each platform allows. Instagram and Facebook are read through Meta’s official API for business accounts; X and LinkedIn do not allow automated reading, so upload the logo and write the bio yourself.')}</small>
            {sres && (
              <div className="im-sum">
                <ul className="sc-res">{sres.profiles.map((p) => (
                  <li key={p.url}>
                    <b>{PNAME[p.platform] ? t(PNAME[p.platform][0], PNAME[p.platform][1]) : p.platform}</b>
                    <span className={'sc-badge ' + (p.status === 'ok' ? 'ok' : p.status === 'partial' ? 'warn' : 'bad')}>
                      {p.status === 'ok' ? t('تمت القراءة', 'Read') : p.status === 'partial' ? t('قراءة جزئية', 'Partly read') : p.status === 'needs_key' ? t('غير متاح الآن', 'Not available yet') : p.status === 'unsupported' ? t('المنصة لا تسمح بالقراءة', 'Platform does not allow reading') : p.status === 'blocked' ? t('الصفحة تمنع القراءة الآلية', 'Page blocks automated reading') : t('تعذّرت القراءة', 'Could not read')}
                    </span>
                    {p.name && <span dir="auto">{p.name}</span>}
                    {p.followers > 0 && <small className="muted">{p.followers.toLocaleString()} {t('متابع', 'followers')}</small>}
                  </li>))}
                </ul>
                <div className="sc-brand">
                  {sres.logo ? <img src={sres.logo} alt="" className="sc-logo" /> : null}
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <b dir="auto">{sres.brand.name || t('نشاطك', 'Your business')}</b>
                    {sres.brand.tagline && <p className="muted" dir="auto" style={{ margin: '2px 0 0' }}>{sres.brand.tagline}</p>}
                    {sres.brand.summary && <p dir="auto" style={{ margin: '6px 0 0', fontSize: 14 }}>{sres.brand.summary}</p>}
                    {(() => { const c = CATEGORIES.find((x) => x.id === sres.brand.category); return c ? <small className="muted">{t('المجال', 'Field')}: {t(c.ar, c.en)}</small> : null; })()}
                  </div>
                  <label className="btn btn-ghost sm">{up ? t('جارٍ الرفع…', 'Uploading…') : sres.logo ? t('استبدل الشعار', 'Replace logo') : t('ارفع الشعار', 'Upload logo')}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { uploadLogo(e.target.files?.[0]); e.target.value = ''; }} /></label>
                </div>
                {!sres.logo && <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t('لم أجد شعاراً في الحسابات. ارفع ملف الشعار ليحلله نجم ويقترح الألوان والحركة.', 'No logo found in the accounts. Upload the logo file so Najm can read it and suggest colours and an animation.')}</p>}
                {sres.photos.length > 0 && <div className="sc-photos">{sres.photos.map((u) => <img key={u} src={u} alt="" />)}</div>}
                <div className="tpl-acc" role="radiogroup" aria-label={t('اللون المميز', 'Accent colour')}>
                  <span>{t('اللون المميز:', 'Accent:')}</span>
                  {[...new Set([...sres.brand.colors, ...(sres.brand.accent ? [sres.brand.accent] : [])])].map((c) => <button key={c} className={'acc-dot' + (accent.toLowerCase() === c.toLowerCase() ? ' on' : '')} role="radio" aria-checked={accent === c} style={{ background: c }} title={c} onClick={() => setAccent(c)} />)}
                  <input className="acc-pick" type="color" value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : '#5B2EFF'} onChange={(e) => setAccent(e.target.value)} aria-label={t('لون آخر', 'Another colour')} />
                  {sres.brand.style && <small className="muted" dir="auto">· {sres.brand.style}</small>}
                </div>
                {sres.logo && <LogoMotionPicker src={sres.logo} alt={sres.brand.name || 'logo'} accent={accent} value={motion} onChange={setMotion} suggested={sres.brand.motions} why={sres.brand.why} />}
                <div className="kinds">{KINDS.filter((k) => k.id !== 'system' && k.id !== 'app').map((k) => <button key={k.id} className={'kind' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>
                <textarea className="input" dir="auto" style={{ height: 'auto', minHeight: 80, padding: 12 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('اختياري: أضف ما لم تذكره حساباتك، مثل الأسعار أو العنوان أو رقم واتساب', 'Optional: add what your accounts do not say, like prices, address or WhatsApp number')} />
                <button className="btn btn-mint" onClick={startFromSocial}>{t('ابنِ موقعي من حساباتي', 'Build my site from my accounts')}</button>
              </div>
            )}
          </div>
        )}

        {mode === 'design' && (
          <div className="card im-card">
            <p className="muted" style={{ margin: 0 }}>{t('ارفع صورة لتصميم يعجبك أو لقطة شاشة من موقعك، أو ملف PDF. يتبع نجم روح التصميم ويبنيه بعناصر حقيقية قابلة للتعديل.', 'Upload a design you like, a screenshot of your site, or a PDF. Najm follows the design and builds it with real, editable elements.')}</p>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t('تصميمك في Figma؟ استخدم «من Figma مباشرة» في الأعلى.', 'Is your design in Figma? Use Straight from Figma above.')}</p>
            <label className="btn btn-ghost" style={{ alignSelf: 'flex-start' }}>{up ? t('جارٍ الرفع…', 'Uploading…') : t('اختر صورة أو PDF', 'Choose an image or PDF')}<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {refs.length > 0 && <ul className="dm-list">{refs.map((r, i) => <li key={r.url}><b dir="ltr">{r.name}</b><button className="btn btn-ghost sm" onClick={() => setRefs((x) => x.filter((_, k) => k !== i))}>{t('إزالة', 'Remove')}</button></li>)}</ul>}
            <div className="kinds">{KINDS.filter((k) => k.id !== 'system').map((k) => <button key={k.id} className={'kind' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>
            <textarea className="input" dir="auto" style={{ height: 'auto', minHeight: 80, padding: 12 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('عن نشاطك: الاسم، ما تقدمه، المدينة، رقم واتساب', 'About your business: name, what you offer, city, WhatsApp number')} />
            <button className="btn btn-mint" style={{ alignSelf: 'flex-start' }} disabled={!refs.length || up} onClick={startFromDesign}>{t('ابنِ من هذا التصميم', 'Build from this design')}</button>
          </div>
        )}
        {mode === 'figma' && (
          <div className="card im-card">
            <p className="muted" style={{ margin: 0 }}>{t('الصق رابط الإطار من Figma (اضغط على الإطار ثم Copy link to selection)، ورمز وصول شخصي من حسابك في Figma. يقرأ نجم النصوص والألوان والخطوط وترتيب الأقسام، ويبني التصميم بعناصر حقيقية قابلة للتعديل.', 'Paste the frame’s Figma link (select the frame, then Copy link to selection) and a personal access token from your Figma account. Najm reads the texts, colours, fonts and section order, and builds the design with real, editable elements.')}</p>
            <input className="input" dir="ltr" value={fig.url} onChange={(e) => setFig({ ...fig, url: e.target.value })} placeholder="https://www.figma.com/design/…?node-id=…" autoCapitalize="off" spellCheck={false} />
            <input className="input" dir="ltr" type="password" autoComplete="off" value={fig.token} onChange={(e) => setFig({ ...fig, token: e.target.value })} placeholder={t('رمز الوصول الشخصي من Figma', 'Figma personal access token')} />
            <small className="muted">{t('تنشئ الرمز من Figma: الإعدادات ← Security ← Personal access tokens، بصلاحية قراءة الملفات فقط. يُستخدم الرمز لهذه القراءة وحدها ولا يُحفظ في نجم، ويمكنك حذفه من Figma بعدها.', 'Create it in Figma: Settings → Security → Personal access tokens, with read-only file access. It is used for this one read and is not stored in Najm; you can delete it in Figma afterwards.')}</small>
            <button className="btn btn-dark" style={{ alignSelf: 'flex-start' }} disabled={busy || !fig.url.trim() || !fig.token.trim()} onClick={readFigma}>{busy ? t('جارٍ القراءة…', 'Reading…') : t('اقرأ التصميم', 'Read the design')}</button>
            {figRes && (
              <div className="im-sum">
                <div className="im-row">{figRes.image && <img src={figRes.image} alt="" style={{ width: 120, borderRadius: 10, border: '1px solid var(--line)' }} />}<div><b dir="auto">{figRes.summary.frame}</b><small className="muted" dir="auto">{figRes.summary.file}{figRes.summary.size ? ' · ' + figRes.summary.size : ''}</small></div></div>
                <ul className="im-facts">
                  <li>{t('أقسام', 'Sections')}: <b>{figRes.summary.sections}</b></li>
                  <li>{t('نصوص', 'Texts')}: <b>{figRes.summary.texts}</b></li>
                  {figRes.summary.colors.length > 0 && <li>{t('الألوان', 'Colours')}: <span className="im-sw">{figRes.summary.colors.map((c) => <i key={c} style={{ background: c }} title={c} />)}</span></li>}
                  {figRes.summary.fonts.length > 0 && <li dir="ltr">{figRes.summary.fonts.join(', ')}</li>}
                </ul>
                <div className="kinds">{KINDS.filter((k) => k.id !== 'system').map((k) => <button key={k.id} className={'kind' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>{t(k.ar, k.en)}</button>)}</div>
                <textarea className="input" dir="auto" style={{ height: 'auto', minHeight: 80, padding: 12 }} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('اختياري: عن نشاطك أو ما تريد تغييره', 'Optional: about your business or what to change')} />
                <button className="btn btn-mint" onClick={startFromFigma}>{t('ابنِ من تصميم Figma', 'Build from the Figma design')}</button>
              </div>
            )}
          </div>
        )}
        {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}
        <p className="muted" style={{ marginTop: 18, fontSize: 14 }}><Link href="/">{t('أو صِف مشروعك بجملة من الصفحة الرئيسية', 'Or describe your project in a sentence on the home page')}</Link></p>
      </main>
    </>
  );
}
