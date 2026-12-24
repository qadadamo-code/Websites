'use client';
import { useState } from 'react';
import { useUI } from '@/components/providers';
import './hub.css';

export type Item = { title: string; caption: string; hashtags: string[]; image: string; format: string; headlines?: string[]; descriptions?: string[]; email?: { subject: string; greeting: string; body: string; signoff: string } };
const chars = (s: string) => Array.from(s).length;
const tags = (it: Item) => it.hashtags.map((h) => (h.startsWith('#') ? h : '#' + h)).join(' ');
const fullText = (it: Item) => (it.email ? `${it.email.subject}\n\n${it.caption}` : it.headlines ? [...it.headlines, ...(it.descriptions || [])].join('\n') : `${it.caption}\n\n${tags(it)}`).trim();

async function imageBlob(url: string): Promise<Blob | null> {
  try { const r = await fetch(url, { mode: 'cors' }); if (!r.ok) return null; const b = await r.blob(); return b.type.startsWith('image/') ? b : null; } catch { return null; }
}
async function toPng(b: Blob): Promise<Blob | null> {
  if (b.type === 'image/png') return b;
  try {
    const bmp = await createImageBitmap(b); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d')?.drawImage(bmp, 0, 0); return await new Promise((res) => c.toBlob((x) => res(x), 'image/png'));
  } catch { return null; }
}

/** Generated posts with ready-to-post actions: copy the caption, download or copy the image, or share both to an app on the phone. */
export function ContentCards({ items, kind }: { items: Item[]; kind: string }) {
  const { t } = useUI();
  const [msg, setMsg] = useState<Record<number, string>>({});
  const say = (i: number, m: string) => { setMsg((x) => ({ ...x, [i]: m })); setTimeout(() => setMsg((x) => ({ ...x, [i]: '' })), 3500); };
  const social = ['post', 'story', 'ad', 'reel'].includes(kind);
  if (!items.length) return null;

  async function copyPart(i: number, text: string) { try { await navigator.clipboard.writeText(text); say(i, t('نُسخ.', 'Copied.')); } catch { say(i, t('تعذّر النسخ.', 'Could not copy.')); } }
  const Field = ({ i, label, text, max }: { i: number; label: string; text: string; max?: number }) => (
    <div className="hx-field"><span className="muted">{label}{max ? <i dir="ltr"> {chars(text)}/{max}</i> : null}</span><p dir="auto">{text}</p>
      <button type="button" className="btn btn-ghost sm" onClick={() => copyPart(i, text)}>{t('انسخ', 'Copy')}</button></div>);
  async function copyText(i: number, it: Item) { try { await navigator.clipboard.writeText(fullText(it)); say(i, t('نُسخ النص.', 'Text copied.')); } catch { say(i, t('تعذّر النسخ.', 'Could not copy.')); } }
  async function download(i: number, it: Item) {
    const b = await imageBlob(it.image);
    if (!b) { window.open(it.image, '_blank', 'noopener'); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `najm-${kind}-${i + 1}.${b.type.includes('png') ? 'png' : 'jpg'}`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function copyBoth(i: number, it: Item) {
    const b = await imageBlob(it.image); const png = b ? await toPng(b) : null;
    try {
      if (!png || typeof ClipboardItem === 'undefined') throw new Error('no');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png, 'text/plain': new Blob([fullText(it)], { type: 'text/plain' }) })]);
      say(i, t('نُسخت الصورة والنص. الصقهما في المنشور.', 'Image and text copied. Paste them into your post.'));
    } catch { await copyText(i, it); say(i, t('نُسخ النص فقط، فهذا المتصفح لا ينسخ الصور. نزّل الصورة.', 'Only the text was copied: this browser cannot copy images. Download the image.')); }
  }
  async function share(i: number, it: Item) {
    const b = await imageBlob(it.image);
    const file = b ? new File([b], `najm-${i + 1}.${b.type.includes('png') ? 'png' : 'jpg'}`, { type: b.type }) : null;
    try {
      try { await navigator.clipboard.writeText(fullText(it)); } catch { /* optional */ }
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: fullText(it), title: it.title });
      else if (navigator.share) await navigator.share({ text: fullText(it), title: it.title });
      else { say(i, t('المشاركة غير متاحة في هذا المتصفح. استخدم التنزيل والنسخ.', 'Sharing is not available in this browser. Use download and copy.')); return; }
      say(i, t('نُسخ النص أيضاً لتلصقه إن لم يظهر تلقائياً.', 'The text was copied too, in case the app does not fill it in.'));
    } catch { /* the owner closed the share sheet */ }
  }

  return (
    <>
      {social && <p className="hx-note">{t('النشر المباشر على فيسبوك وإنستغرام من نجم يحتاج موافقة Meta على تطبيقنا، ولم تصدر بعد. إلى حينها: نزّل الصورة وانسخ النص، أو اضغط «شارك» على الجوال لإرسالهما مباشرة إلى إنستغرام أو فيسبوك أو واتساب.', 'Posting straight to Facebook and Instagram from Najm needs Meta to approve our app, which has not happened yet. Until then: download the image and copy the text, or tap Share on your phone to send both to Instagram, Facebook or WhatsApp.')}</p>}
      <div className="grid g3">{items.map((it, i) => (
        <div key={i} className="card c-item">
          {kind !== 'google' && kind !== 'email' && it.image && <img src={it.image} alt="" loading="lazy" className={it.format === 'story' || it.format === 'reel' ? 'tall' : ''} />}
          {it.headlines ? <>
            {it.headlines.map((h, k) => <Field key={'h' + k} i={i} label={t(`عنوان ${k + 1}`, `Headline ${k + 1}`)} text={h} max={30} />)}
            {(it.descriptions || []).map((d, k) => <Field key={'d' + k} i={i} label={t(`وصف ${k + 1}`, `Description ${k + 1}`)} text={d} max={90} />)}
          </> : it.email ? <>
            <Field i={i} label={t('عنوان الرسالة', 'Subject')} text={it.email.subject} />
            <Field i={i} label={t('التحية', 'Greeting')} text={it.email.greeting} />
            <Field i={i} label={t('نص الرسالة', 'Body')} text={it.email.body} />
            <Field i={i} label={t('الختام', 'Sign-off')} text={it.email.signoff} />
            <span className="muted" style={{ fontSize: 13 }}>{t('مسودة فقط: نجم لا يرسل هذه الرسالة.', 'Draft only: Najm does not send this email.')}</span>
          </> : <><b>{it.title}</b><p className="hx-cap">{it.caption}</p></>}
          {it.hashtags.length > 0 && <p className="muted" style={{ fontSize: 13, margin: 0 }}>{tags(it)}</p>}
          <div className="hx-acts">
            <button className="btn btn-ghost sm" onClick={() => copyText(i, it)}>{it.headlines || it.email ? t('انسخ الكل', 'Copy all') : t('انسخ النص', 'Copy text')}</button>
            {social && !it.image && <button className="btn btn-ghost sm" onClick={() => share(i, it)}>{t('شارك', 'Share')}</button>}
            {social && it.image && <><button className="btn btn-ghost sm" onClick={() => download(i, it)}>{t('نزّل الصورة', 'Download image')}</button>
              <button className="btn btn-ghost sm" onClick={() => copyBoth(i, it)}>{t('انسخ الصورة والنص', 'Copy image and text')}</button>
              <button className="btn btn-ghost sm" onClick={() => share(i, it)}>{t('شارك', 'Share')}</button></>}
          </div>
          {msg[i] && <span className="hx-ok">{msg[i]}</span>}
        </div>))}</div>
    </>
  );
}
