'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import type { Item } from './ContentCards';
import './hub.css';

type Slide = { title: string; points: string; image: string };
const toSlides = (items: Item[]): Slide[] => items.map((it) => ({ title: it.title, points: it.caption, image: it.image }));
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeImg = (u: string) => (/^https:\/\/[^\s"'<>]+$/.test(u) ? u : '');

/** One self-contained HTML file: every slide a full screen, arrows or a tap to move, and a print layout for PDF. */
function deckHtml(slides: Slide[], name: string, brand: string, logo: string, rtl: boolean): string {
  const c = /^#[0-9a-fA-F]{3,8}$/.test(brand) ? brand : '#1A0B3D';
  const lg = safeImg(logo);
  const body = slides.map((s, i) => {
    const img = safeImg(s.image);
    const pts = s.points.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('');
    return `<section class="sl${i === 0 ? ' cover' : ''}">${img ? `<div class="im" style="background-image:url('${esc(img)}')"></div>` : ''}<div class="tx"><h${i === 0 ? 1 : 2}>${esc(s.title)}</h${i === 0 ? 1 : 2}>${pts ? `<ul>${pts}</ul>` : ''}</div>${lg ? `<img class="lg" src="${esc(lg)}" alt="">` : ''}<span class="n">${i + 1} / ${slides.length}</span></section>`;
  }).join('\n');
  return `<!doctype html><html lang="${rtl ? 'ar' : 'en'}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box}html,body{margin:0;background:#111;font-family:'IBM Plex Sans Arabic',system-ui,sans-serif}
.sl{position:relative;width:100vw;height:100vh;display:none;grid-template-columns:1fr 1fr;background:#fff;color:#1d1d1f;overflow:hidden}.sl.on{display:grid}
.sl .im{background:center/cover no-repeat}.sl .tx{padding:7vh 6vw;display:flex;flex-direction:column;justify-content:center;gap:2vh}
.sl h1{font-size:5.4vw;line-height:1.15;margin:0;color:${c}}.sl h2{font-size:3.4vw;line-height:1.2;margin:0;color:${c}}
.sl ul{margin:0;padding-inline-start:1.2em;font-size:1.9vw;line-height:1.6}.sl li::marker{color:${c}}
.sl.cover{grid-template-columns:1fr}.sl.cover .im{position:absolute;inset:0;opacity:.25}.sl.cover .tx{position:relative;align-items:center;text-align:center}
.lg{position:absolute;bottom:3vh;inset-inline-end:3vw;height:6vh;object-fit:contain}.n{position:absolute;bottom:3vh;inset-inline-start:3vw;font-size:1.2vw;color:#888}
@media (max-aspect-ratio:1/1){.sl{grid-template-columns:1fr;grid-template-rows:40% 1fr}.sl h1{font-size:9vw}.sl h2{font-size:7vw}.sl ul{font-size:4.4vw}}
@media print{@page{size:landscape;margin:0}body{background:#fff}.sl{display:grid!important;width:100%;height:100vh;page-break-after:always;break-after:page}}
</style></head><body>
${body}
<script>(function(){var s=document.querySelectorAll('.sl'),i=0;function go(k){i=Math.max(0,Math.min(s.length-1,k));s.forEach(function(e,j){e.classList.toggle('on',j===i)})}go(0);
var rtl=document.dir==='rtl';document.addEventListener('keydown',function(e){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){go(i+((e.key==='ArrowRight')!==rtl?1:-1))}else if(e.key===' '||e.key==='PageDown')go(i+1);else if(e.key==='PageUp')go(i-1);else if(e.key==='Home')go(0);else if(e.key==='End')go(s.length-1)});
document.addEventListener('click',function(e){go(i+((e.clientX>innerWidth/2)!==rtl?1:-1))})})()</script></body></html>`;
}

/** An editable presentation: change any slide's heading, points or picture, add, move or remove slides,
 *  then present it full screen, download it as one HTML file, or print it to PDF. Edits are saved with the content. */
export function SlidesDeck({ projectId, name, brand, logo, items, contentId, rtl = true }: { projectId: string; name: string; brand?: string; logo?: string; items: Item[]; contentId: string | null; rtl?: boolean }) {
  const { t } = useUI();
  const [slides, setSlides] = useState<Slide[]>(() => toSlides(items));
  const [saved, setSaved] = useState(true);
  const [msg, setMsg] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => { setSlides(toSlides(items)); setSaved(true); }, [items]);
  if (!slides.length) return null;
  const set = (i: number, k: keyof Slide, v: string) => { setSlides((x) => x.map((s, j) => (j === i ? { ...s, [k]: v } : s))); setSaved(false); };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= slides.length) return; const x = [...slides]; [x[i], x[j]] = [x[j], x[i]]; setSlides(x); setSaved(false); };
  const remove = (i: number) => { if (slides.length > 1) { setSlides(slides.filter((_, j) => j !== i)); setSaved(false); } };
  const add = (i: number) => { const x = [...slides]; x.splice(i + 1, 0, { title: t('شريحة جديدة', 'New slide'), points: '', image: '' }); setSlides(x); setSaved(false); };
  const html = () => deckHtml(slides, name, brand || '', logo || '', rtl);

  async function save() {
    if (!contentId) return setMsg(t('لا يمكن حفظ هذا العرض. أنشئه من جديد.', 'This deck cannot be saved. Generate it again.'));
    const content = { topic: '', items: slides.map((s) => ({ title: s.title.slice(0, 200), caption: s.points.slice(0, 2000), hashtags: [], image: s.image, image_prompt: '', format: 'post' })) };
    const { error } = await sb().from('najm_content').update({ content }).eq('id', contentId).eq('project_id', projectId);
    setMsg(error ? t('تعذّر الحفظ.', 'Could not save.') : t('حُفظ العرض.', 'Deck saved.')); if (!error) setSaved(true);
  }
  function present() {
    const w = window.open('', '_blank'); if (!w) return setMsg(t('اسمح بالنوافذ المنبثقة لعرض الشرائح.', 'Allow pop-ups to present.'));
    w.document.open(); w.document.write(html()); w.document.close();
    w.document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function download() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html()], { type: 'text/html' }));
    a.download = (name || 'najm').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60) + '-presentation.html'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function print() {
    const f = frame.current; if (!f) return;
    f.srcdoc = html();
    f.onload = () => { try { f.contentWindow?.focus(); f.contentWindow?.print(); } catch { setMsg(t('تعذّرت الطباعة.', 'Could not print.')); } };
  }

  return (
    <div className="deck">
      <div className="deck-bar">
        <button className="btn btn-dark sm" onClick={present}>{t('اعرض', 'Present')}</button>
        <button className="btn btn-ghost sm" onClick={print}>{t('اطبع أو احفظ PDF', 'Print or save PDF')}</button>
        <button className="btn btn-ghost sm" onClick={download}>{t('نزّل ملف HTML', 'Download HTML')}</button>
        <button className="btn btn-mint sm" disabled={saved} onClick={save}>{saved ? t('محفوظ', 'Saved') : t('احفظ التعديلات', 'Save changes')}</button>
        {msg && <span className="muted">{msg}</span>}
      </div>
      <p className="muted">{t('عدّل أي عنوان أو نقطة مباشرة، وكل سطر في النقاط نقطة مستقلة. أثناء العرض تنتقل بالأسهم أو بالضغط على جانب الشاشة.', 'Edit any heading or point directly; each line is one point. While presenting, use the arrow keys or tap a side of the screen.')}</p>
      <ol className="deck-list">
        {slides.map((s, i) => (
          <li key={i} className="deck-sl">
            <div className="deck-th" style={safeImg(s.image) ? { backgroundImage: `url("${safeImg(s.image)}")` } : undefined}><b>{i + 1}</b></div>
            <div className="deck-ed">
              <input className="input" dir="auto" value={s.title} maxLength={200} onChange={(e) => set(i, 'title', e.target.value)} aria-label={t('العنوان', 'Heading')} />
              <textarea className="input" dir="auto" rows={4} value={s.points} maxLength={2000} onChange={(e) => set(i, 'points', e.target.value)} aria-label={t('النقاط', 'Points')} />
              <input className="input" dir="ltr" value={s.image} maxLength={600} placeholder="https://…" onChange={(e) => set(i, 'image', e.target.value.trim())} aria-label={t('رابط الصورة', 'Image link')} />
            </div>
            <div className="deck-act">
              <button className="chip" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('لأعلى', 'Up')}><ArrowUp size={14} /></button>
              <button className="chip" onClick={() => move(i, 1)} disabled={i === slides.length - 1} aria-label={t('لأسفل', 'Down')}><ArrowDown size={14} /></button>
              <button className="chip" onClick={() => add(i)} aria-label={t('أضف شريحة بعدها', 'Add a slide after')}><Plus size={14} /></button>
              <button className="chip" onClick={() => remove(i)} disabled={slides.length < 2} aria-label={t('احذف', 'Delete')}><Trash2 size={14} /></button>
            </div>
          </li>
        ))}
      </ol>
      <iframe ref={frame} title="print" style={{ position: 'absolute', width: 0, height: 0, border: 0 }} />
    </div>
  );
}
