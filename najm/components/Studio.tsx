'use client';
import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import { ArrowUp, ArrowDown, Copy, EyeOff, Eye, Trash2, Undo2, Redo2, Wand2, X, Layers, Palette, MousePointer2, Bookmark, Plus, GripVertical, ImagePlus, ListTree } from 'lucide-react';
import { annotate, applyOps, colorVars, parseTree, sectionsOf, type Anim, type Hover, type Op, type StyleMap } from '@/lib/visualEdit';
import { READY_BLOCKS } from '@/lib/blocks';
import { listAssets, saveBlock, type Asset } from '@/lib/library';
import { LibraryPicker } from '@/components/LibraryPicker';

// NAJM Studio: click an element in the preview, change its look with controls, move, copy, hide or delete it,
// reorder the page sections, and change the page colours. Nothing costs stars; saving replays the same
// operations on the server and keeps a version.

export type Picked = { nid: number; tag: string; text: string; html: string; chain: { nid: number; tag: string }[]; style: StyleMap; y?: number; anim?: string; hover?: string; src?: string };

const FONTS: [string, string][] = [["'IBM Plex Sans Arabic', sans-serif", 'IBM Plex Arabic'], ["'Cairo', sans-serif", 'Cairo'], ["'Tajawal', sans-serif", 'Tajawal'], ["'Almarai', sans-serif", 'Almarai'], ["'Amiri', serif", 'Amiri'], ["'Reem Kufi', sans-serif", 'Reem Kufi'], ["'Inter', sans-serif", 'Inter'], ["'Playfair Display', serif", 'Playfair'], ['inherit', '—']];
const SHADOWS: [string, string, string][] = [['none', 'بلا ظل', 'None'], ['0 2px 8px rgba(0,0,0,.08)', 'خفيف', 'Soft'], ['0 8px 24px rgba(0,0,0,.12)', 'متوسط', 'Medium'], ['0 20px 50px rgba(0,0,0,.18)', 'عميق', 'Deep']];
const BORDERS: [string, string, string][] = [['none', 'بلا إطار', 'None'], ['1px solid rgba(127,127,127,.25)', 'رفيع', 'Thin'], ['2px solid currentColor', 'بلون النص', 'Text colour'], ['2px dashed rgba(127,127,127,.5)', 'متقطع', 'Dashed']];
const HOVER_NAMES: [Hover, string, string][] = [['', 'بلا تأثير', 'None'], ['lift', 'يرتفع قليلاً', 'Lift'], ['grow', 'يكبر قليلاً', 'Grow'], ['glow', 'هالة مضيئة', 'Glow'], ['dim', 'يخفت قليلاً', 'Dim'], ['underline', 'خط تحت النص', 'Underline']];
const ANIM_NAMES: [Anim, string, string][] = [['', 'بلا حركة', 'None'], ['fade-up', 'ظهور من الأسفل', 'Rise in'], ['fade', 'ظهور تدريجي', 'Fade in'], ['zoom', 'تكبير', 'Zoom in'], ['slide-start', 'انزلاق من البداية', 'Slide from start'], ['slide-end', 'انزلاق من النهاية', 'Slide from end']];

const TAGS: Record<string, [string, string]> = {
  section: ['قسم', 'Section'], header: ['الرأس', 'Header'], footer: ['التذييل', 'Footer'], nav: ['القائمة', 'Menu'], h1: ['عنوان رئيسي', 'Main heading'], h2: ['عنوان', 'Heading'], h3: ['عنوان فرعي', 'Subheading'],
  p: ['فقرة', 'Paragraph'], a: ['رابط', 'Link'], button: ['زر', 'Button'], img: ['صورة', 'Image'], div: ['صندوق', 'Box'], ul: ['قائمة', 'List'], li: ['عنصر قائمة', 'List item'], span: ['نص', 'Text'], form: ['نموذج', 'Form'], input: ['حقل', 'Field'],
};
const toHex = (c: string) => {
  const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return /^#[0-9a-f]{6}$/i.test(c) ? c : '#000000';
  const [r, g, b] = m[1].split(',').map((x) => parseInt(x)); return '#' + [r, g, b].map((x) => (x || 0).toString(16).padStart(2, '0')).join('');
};

export function useStudio(html: string, frame: RefObject<HTMLIFrameElement | null>) {
  const [on, setOn] = useState(false);
  const [ops, setOps] = useState<Op[]>([]);
  const [redo, setRedo] = useState<Op[]>([]);
  const [sel, setSel] = useState<Picked | null>(null);
  const [scrollY, setScrollY] = useState(0);
  const working = useMemo(() => (ops.length ? applyOps(html, ops) : html), [html, ops]);
  const doc = useMemo(() => (on && working ? annotate(working) : ''), [on, working]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const d = e.data as (Picked & { najmPick?: number }) | null;
      if (d && d.najmPick === 1) { setSel(d); setScrollY(Number(d.y) || 0); }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [frame]);
  const sync = useCallback(() => { frame.current?.contentWindow?.postMessage({ najmPickMode: on, najmScroll: scrollY }, '*'); if (on && sel) setTimeout(() => frame.current?.contentWindow?.postMessage({ najmSelect: sel.nid }, '*'), 300); }, [on, frame, scrollY, sel]);
  const push = (op: Op, keepSel = true) => { setOps((x) => [...x, op]); setRedo([]); if (!keepSel) setSel(null); };
  const undo = () => setOps((x) => { if (!x.length) return x; setRedo((r) => [x[x.length - 1], ...r]); return x.slice(0, -1); });
  const again = () => setRedo((r) => { if (!r.length) return r; setOps((x) => [...x, r[0]]); return r.slice(1); });
  const reset = () => { setOps([]); setRedo([]); setSel(null); };
  const select = (nid: number) => frame.current?.contentWindow?.postMessage({ najmSelect: nid }, '*');
  return { on, setOn, ops, working, doc, sel, setSel, push, undo, again, reset, redoCount: redo.length, sync, select };
}

export function StudioPanel({ studio, t, saving, note, onSave, onAsk }: {
  studio: ReturnType<typeof useStudio>; t: (a: string, b: string) => string; saving: boolean; note: string;
  onSave: () => void; onAsk: (p: Picked) => void;
}) {
  const { sel, push, working } = studio;
  const [tab, setTab] = useState<'el' | 'sections' | 'colors' | 'layers'>('el');
  const sections = useMemo(() => (tab === 'sections' ? sectionsOf(working) : []), [tab, working]);
  const vars = useMemo(() => (tab === 'colors' ? colorVars(working) : []), [tab, working]);
  // layers: the page's element tree (scripts and styles left out), indented, so any element can be picked by name
  const layers = useMemo(() => {
    if (tab !== 'layers') return [];
    const nodes = parseTree(working); const depth = new Map<number, number>(); const out: { nid: number; d: number; tag: string; hint: string }[] = [];
    for (const n of nodes) {
      if (['script', 'style', 'noscript', 'template', 'br', 'meta', 'link'].includes(n.name)) continue;
      const d = n.parent >= 0 ? (depth.get(n.parent) ?? 0) + 1 : 0; depth.set(n.nid, d);
      if (d > 7 || out.length >= 400) continue;
      const tag = working.slice(n.start, n.openEnd);
      const id = /\sid\s*=\s*["']([^"']+)/i.exec(tag)?.[1]; const cls = /\sclass\s*=\s*["']([^"' ]+)/i.exec(tag)?.[1];
      const txt = n.children.length ? '' : working.slice(n.openEnd, n.end).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
      out.push({ nid: n.nid, d, tag: n.name, hint: txt || (id ? '#' + id : cls ? '.' + cls : '') });
    }
    return out;
  }, [tab, working]);
  const style = (st: StyleMap) => sel && push({ t: 'style', nid: sel.nid, style: st });
  const label = (tag: string) => { const x = TAGS[tag]; return x ? t(x[0], x[1]) : tag; };
  // sections: drag to reorder, save one to the library, add a ready or saved one
  const [dragI, setDragI] = useState<number | null>(null); const [overI, setOverI] = useState<number | null>(null);
  const [adding, setAdding] = useState(false); const [saved, setSaved] = useState<Asset[] | null>(null);
  const [secMsg, setSecMsg] = useState(''); const [libImg, setLibImg] = useState(false);
  const [grad, setGrad] = useState<[string, string]>(['#6D28D9', '#F59E0B']);
  useEffect(() => { if (adding && saved === null) listAssets(['block']).then((x) => setSaved(x || [])); }, [adding, saved]);
  function drop(i: number) {
    const from = dragI; setDragI(null); setOverI(null);
    if (from === null || from === i || !sections[from] || !sections[i]) return;
    push({ t: 'move', nid: sections[from].nid, to: sections[i].nid, pos: from < i ? 'after' : 'before' }, false);
  }
  async function keep(nid: number, name: string) {
    const nd = parseTree(working)[nid]; if (!nd) return;
    setSecMsg('');
    const e = await saveBlock(name, working.slice(nd.start, nd.end));
    setSecMsg(e === null ? t('حُفظ القسم في مكتبتك، وتستطيع إضافته إلى أي مشروع.', 'Section saved to your library; add it to any project.') : e === 'BIG' ? t('هذا القسم أكبر من أن يُحفظ.', 'This section is too large to save.') : e === 'FULL' ? t('المكتبة ممتلئة.', 'The library is full.') : t('تعذّر الحفظ.', 'Could not save.'));
    setSaved(null);
  }
  const addBlock = (html: string) => { push({ t: 'insert', nid: -1, html }, false); setAdding(false); setSecMsg(t('أُضيف القسم قبل التذييل. اسحبه إلى المكان الذي تريده.', 'Section added before the footer. Drag it where you want.')); };
  const isText = sel && !['img', 'input', 'ul', 'form'].includes(sel.tag);
  return (
    <div className="stu" role="region" aria-label={t('المحرر البصري', 'Visual editor')}>
      <div className="stu-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'el'} className={tab === 'el' ? 'on' : ''} onClick={() => setTab('el')}><MousePointer2 size={14} />{t('العنصر', 'Element')}</button>
        <button role="tab" aria-selected={tab === 'sections'} className={tab === 'sections' ? 'on' : ''} onClick={() => setTab('sections')}><Layers size={14} />{t('الأقسام', 'Sections')}</button>
        <button role="tab" aria-selected={tab === 'layers'} className={tab === 'layers' ? 'on' : ''} onClick={() => setTab('layers')}><ListTree size={14} />{t('الطبقات', 'Layers')}</button>
        <button role="tab" aria-selected={tab === 'colors'} className={tab === 'colors' ? 'on' : ''} onClick={() => setTab('colors')}><Palette size={14} />{t('الألوان', 'Colours')}</button>
        <span className="stu-sp" />
        <button className="chip" onClick={studio.undo} disabled={!studio.ops.length} title={t('تراجع', 'Undo')} aria-label="undo"><Undo2 size={14} /></button>
        <button className="chip" onClick={studio.again} disabled={!studio.redoCount} title={t('إعادة', 'Redo')} aria-label="redo"><Redo2 size={14} /></button>
      </div>
      {tab === 'el' && (!sel ? <p className="muted stu-hint">{t('اضغط على أي عنصر في المعاينة لتعديله.', 'Click any element in the preview to edit it.')}</p> : (
        <div className="stu-el">
          <div className="stu-crumbs">{sel.chain.map((c, i) => <button key={c.nid} className={i === sel.chain.length - 1 ? 'on' : ''} onClick={() => studio.select(c.nid)}>{label(c.tag)}</button>)}</div>
          {sel.text && <small className="muted stu-txt" dir="auto">{sel.text}</small>}
          <div className="stu-grid">
            {isText && <label>{t('لون النص', 'Text colour')}<input type="color" value={toHex(sel.style.color)} onChange={(e) => style({ color: e.target.value })} /></label>}
            <label>{t('الخلفية', 'Background')}<input type="color" value={toHex(sel.style['background-color'])} onChange={(e) => style({ 'background-color': e.target.value })} /></label>
            {isText && <label>{t('حجم الخط', 'Font size')}<input type="range" min={10} max={72} value={parseInt(sel.style['font-size']) || 16} onChange={(e) => { const v = e.target.value + 'px'; studio.setSel({ ...sel, style: { ...sel.style, 'font-size': v } }); style({ 'font-size': v }); }} /><span dir="ltr">{sel.style['font-size']}</span></label>}
            <label>{t('المسافة الداخلية', 'Padding')}<select value="" onChange={(e) => e.target.value && style({ padding: e.target.value })}><option value="">—</option>{['0', '8px', '16px', '24px', '40px', '64px'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label>{t('الزوايا', 'Corners')}<select value="" onChange={(e) => e.target.value && style({ 'border-radius': e.target.value })}><option value="">—</option>{['0', '6px', '12px', '20px', '999px'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            {isText && <label>{t('المحاذاة', 'Align')}<select value="" onChange={(e) => e.target.value && style({ 'text-align': e.target.value })}><option value="">—</option><option value="start">{t('بداية', 'Start')}</option><option value="center">{t('وسط', 'Centre')}</option><option value="end">{t('نهاية', 'End')}</option></select></label>}
            {isText && <label>{t('السماكة', 'Weight')}<select value="" onChange={(e) => e.target.value && style({ 'font-weight': e.target.value })}><option value="">—</option><option value="400">{t('عادي', 'Regular')}</option><option value="600">{t('متوسط', 'Semibold')}</option><option value="800">{t('عريض', 'Bold')}</option></select></label>}
            <label>{t('الهامش الخارجي', 'Margin')}<select value="" onChange={(e) => e.target.value && style({ margin: e.target.value })}><option value="">—</option>{['0', '8px 0', '16px 0', '32px 0', '0 auto', '48px auto'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            {isText && <label>{t('نوع الخط', 'Font')}<select value="" onChange={(e) => e.target.value && style({ 'font-family': e.target.value })}><option value="">—</option>{FONTS.map(([v, n]) => <option key={n} value={v}>{n}</option>)}</select></label>}
            {isText && <label>{t('تباعد الأحرف', 'Letter spacing')}<select value="" onChange={(e) => e.target.value && style({ 'letter-spacing': e.target.value })}><option value="">—</option>{['0', '0.5px', '1px', '2px', '-0.5px'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>}
            <label>{t('الظل', 'Shadow')}<select value="" onChange={(e) => e.target.value && style({ 'box-shadow': e.target.value === 'none' ? 'none' : e.target.value })}><option value="">—</option>{SHADOWS.map(([v, ar, en]) => <option key={ar} value={v}>{t(ar, en)}</option>)}</select></label>
            <label>{t('الإطار', 'Border')}<select value="" onChange={(e) => e.target.value && style({ border: e.target.value })}><option value="">—</option>{BORDERS.map(([v, ar, en]) => <option key={ar} value={v}>{t(ar, en)}</option>)}</select></label>
            <label>{t('خلفية متدرجة', 'Gradient')}<span className="stu-grad"><input type="color" value={grad[0]} onChange={(e) => setGrad([e.target.value, grad[1]])} aria-label="from" /><input type="color" value={grad[1]} onChange={(e) => setGrad([grad[0], e.target.value])} aria-label="to" /><button className="chip" onClick={() => style({ background: `linear-gradient(135deg, ${grad[0]}, ${grad[1]})` })}>{t('طبّق', 'Apply')}</button></span></label>
            <label>{t('حركة الظهور', 'Entrance animation')}<select value={sel.anim || ''} onChange={(e) => { const a = e.target.value as Anim; studio.setSel({ ...sel, anim: a }); push({ t: 'anim', nid: sel.nid, anim: a }); }}>{ANIM_NAMES.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select></label>
            <label>{t('عند مرور المؤشر', 'On hover')}<select value={sel.hover || ''} onChange={(e) => { const h = e.target.value as Hover; studio.setSel({ ...sel, hover: h }); push({ t: 'hover', nid: sel.nid, hover: h }); }}>{HOVER_NAMES.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select></label>
            <label>{t('الشفافية', 'Opacity')}<input type="range" min={10} max={100} value={Math.round((parseFloat(sel.style.opacity) || 1) * 100)} onChange={(e) => { const v = String(Number(e.target.value) / 100); studio.setSel({ ...sel, style: { ...sel.style, opacity: v } }); style({ opacity: v }); }} /></label>
          </div>
          <div className="stu-acts">
            <button className="chip" onClick={() => push({ t: 'up', nid: sel.nid }, false)} title={t('حرّك للأعلى', 'Move up')} aria-label="up"><ArrowUp size={14} /></button>
            <button className="chip" onClick={() => push({ t: 'down', nid: sel.nid }, false)} title={t('حرّك للأسفل', 'Move down')} aria-label="down"><ArrowDown size={14} /></button>
            <button className="chip" onClick={() => push({ t: 'duplicate', nid: sel.nid }, false)} title={t('تكرار', 'Duplicate')} aria-label="duplicate"><Copy size={14} /></button>
            <button className="chip" onClick={() => push({ t: 'hide', nid: sel.nid }, false)} title={t('إخفاء', 'Hide')} aria-label="hide"><EyeOff size={14} /></button>
            <button className="chip" onClick={() => push({ t: 'delete', nid: sel.nid }, false)} title={t('حذف', 'Delete')} aria-label="delete"><Trash2 size={14} /></button>
            {sel.tag === 'img' && <button className="btn btn-ghost sm" onClick={() => setLibImg(true)}><ImagePlus size={14} />{t('بدّل من مكتبتي', 'Swap from my library')}</button>}
            <button className="btn btn-ghost sm" onClick={() => onAsk(sel)}><Wand2 size={14} />{t('اطلب من نجم تعديله', 'Ask Najm to change it')}</button>
          </div>
        </div>))}
      {tab === 'sections' && <small className="muted stu-hint">{t('اسحب أي قسم وأفلته في مكانه الجديد، أو استخدم الأسهم.', 'Drag any section to its new place, or use the arrows.')}</small>}
      {tab === 'sections' && (<ul className="stu-secs">{sections.map((s, i) => (
        <li key={s.nid + ':' + i} className={(s.hidden ? 'off' : '') + (overI === i && dragI !== null && dragI !== i ? ' drop' : '') + (dragI === i ? ' drag' : '')}
          draggable onDragStart={(e) => { setDragI(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }}
          onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (overI !== i) setOverI(i); }}
          onDrop={(e) => { e.preventDefault(); drop(i); }} onDragEnd={() => { setDragI(null); setOverI(null); }}>
          <GripVertical size={14} className="stu-grip" aria-hidden /><span dir="auto">{label(s.name)} · {s.label}</span>
          <button className="chip" onClick={() => keep(s.nid, s.label)} title={t('احفظه في مكتبتي', 'Save to my library')} aria-label="save"><Bookmark size={13} /></button>
          <button className="chip" disabled={i === 0} onClick={() => push({ t: 'up', nid: s.nid }, false)} aria-label="up"><ArrowUp size={13} /></button>
          <button className="chip" disabled={i === sections.length - 1} onClick={() => push({ t: 'down', nid: s.nid }, false)} aria-label="down"><ArrowDown size={13} /></button>
          <button className="chip" onClick={() => push({ t: s.hidden ? 'show' : 'hide', nid: s.nid }, false)} aria-label="hide">{s.hidden ? <Eye size={13} /> : <EyeOff size={13} />}</button>
        </li>))}{sections.length === 0 && <li className="muted">{t('لم أجد أقساماً واضحة في هذه الصفحة.', 'No clear sections found on this page.')}</li>}</ul>)}
      {tab === 'sections' && (<div className="stu-add">
        {secMsg && <small className="muted">{secMsg}</small>}
        {!adding ? <button className="btn btn-ghost sm" onClick={() => setAdding(true)}><Plus size={14} />{t('أضف قسماً جاهزاً', 'Add a ready section')}</button> : (<>
          <b>{t('أقسام جاهزة', 'Ready sections')}</b>
          <div className="stu-blocks">{READY_BLOCKS.map((b) => <button key={b.id} className="chip" onClick={() => addBlock(b.html)}>{t(b.ar, b.en)}</button>)}</div>
          <b>{t('أقسامك المحفوظة', 'Your saved sections')}</b>
          <div className="stu-blocks">{saved === null ? <small className="muted">{t('جارٍ التحميل…', 'Loading…')}</small> : saved.length === 0 ? <small className="muted">{t('احفظ أي قسم بزر العلامة ليظهر هنا في كل مشاريعك.', 'Save any section with the bookmark button to reuse it in all your projects.')}</small>
            : saved.map((b) => <button key={b.id} className="chip" dir="auto" onClick={() => b.html && addBlock(b.html)}>{b.name}</button>)}</div>
          <button className="btn btn-ghost sm" onClick={() => setAdding(false)}>{t('إغلاق', 'Close')}</button>
        </>)}
      </div>)}
      {libImg && sel && <LibraryPicker kinds={['image', 'logo']} t={t} onClose={() => setLibImg(false)} onPick={(a) => { setLibImg(false); if (a.url) push({ t: 'src', nid: sel.nid, url: a.url }); }} />}
      {tab === 'layers' && (<ul className="stu-layers">{layers.map((l) => (
        <li key={l.nid} style={{ paddingInlineStart: 6 + l.d * 12 }} className={sel?.nid === l.nid ? 'on' : ''}>
          <button onClick={() => { studio.select(l.nid); setTab('el'); }}><b>{label(l.tag)}</b>{l.hint && <span dir="auto"> · {l.hint}</span>}</button>
        </li>))}</ul>)}
      {tab === 'colors' && (<div className="stu-vars">{vars.length === 0 ? <p className="muted">{t('هذه الصفحة لا تعرّف ألوانها كمتغيرات. غيّر لون أي عنصر من تبويب «العنصر»، أو اطلب من نجم توحيد الألوان.', 'This page does not define its colours as variables. Change any element from the Element tab, or ask Najm to unify the colours.')}</p>
        : vars.map((v) => <label key={v.name}><span dir="ltr">--{v.name}</span><input type="color" defaultValue={toHex(v.value.startsWith('#') && v.value.length === 4 ? '#' + v.value.slice(1).split('').map((c) => c + c).join('') : v.value)} onChange={(e) => push({ t: 'var', name: v.name, value: e.target.value })} /></label>)}</div>)}
      <div className="stu-foot">
        <small className="muted">{studio.ops.length ? t(`${studio.ops.length} تعديل لم يُحفظ. التعديل البصري مجاني ولا يستهلك نجوماً.`, `${studio.ops.length} unsaved change(s). Visual edits are free.`) : t('التعديل البصري مجاني ولا يستهلك نجوماً.', 'Visual edits are free and use no stars.')}</small>
        {note && <small className="err">{note}</small>}
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="btn btn-ghost sm" onClick={() => { studio.reset(); studio.setOn(false); }}><X size={14} />{t('إلغاء', 'Cancel')}</button>
          <button className="btn btn-dark sm" disabled={!studio.ops.length || saving} onClick={onSave}>{saving ? t('جارٍ الحفظ…', 'Saving…') : t('احفظ التعديلات', 'Save changes')}</button>
        </div>
      </div>
    </div>
  );
}
