'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowUp, ArrowDown, Copy, EyeOff, Eye, Trash2, Undo2, Redo2, Wand2, X, Layers, Palette, MousePointer2, Bookmark, Plus, GripVertical, ImagePlus, ListTree, ClipboardCopy, ClipboardPaste, LayoutGrid, Smartphone, Tablet, Monitor, MousePointerClick, Type } from 'lucide-react';
import { annotate, applyOps, colorVars, globalValue, parseTree, sectionsOf, type Anim, type GTarget, type Hover, type Op, type State, type StyleMap } from '@/lib/visualEdit';
import { READY_BLOCKS } from '@/lib/blocks';
import { listAssets, saveBlock, type Asset } from '@/lib/library';
import { groupBlocks, variantName, nextVariant } from '@/lib/blockVariants';
import { LibraryPicker } from '@/components/LibraryPicker';

// NAJM Studio: click an element in the preview, change its look with controls, move, copy, hide or delete it,
// reorder the page sections, and change the page colours. Nothing costs stars; saving replays the same
// operations on the server and keeps a version.

export type Picked = { nid: number; tag: string; text: string; html: string; chain: { nid: number; tag: string }[]; style: StyleMap; y?: number; anim?: string; hover?: string; src?: string; add?: boolean };

const FONTS: [string, string][] = [["'IBM Plex Sans Arabic', sans-serif", 'IBM Plex Arabic'], ["'Cairo', sans-serif", 'Cairo'], ["'Tajawal', sans-serif", 'Tajawal'], ["'Almarai', sans-serif", 'Almarai'], ["'Amiri', serif", 'Amiri'], ["'Reem Kufi', sans-serif", 'Reem Kufi'], ["'Inter', sans-serif", 'Inter'], ["'Playfair Display', serif", 'Playfair'], ['inherit', '—']];
const SHADOWS: [string, string, string][] = [['none', 'بلا ظل', 'None'], ['0 2px 8px rgba(0,0,0,.08)', 'خفيف', 'Soft'], ['0 8px 24px rgba(0,0,0,.12)', 'متوسط', 'Medium'], ['0 20px 50px rgba(0,0,0,.18)', 'عميق', 'Deep']];
const BORDERS: [string, string, string][] = [['none', 'بلا إطار', 'None'], ['1px solid rgba(127,127,127,.25)', 'رفيع', 'Thin'], ['2px solid currentColor', 'بلون النص', 'Text colour'], ['2px dashed rgba(127,127,127,.5)', 'متقطع', 'Dashed']];
const HOVER_NAMES: [Hover, string, string][] = [['', 'بلا تأثير', 'None'], ['lift', 'يرتفع قليلاً', 'Lift'], ['grow', 'يكبر قليلاً', 'Grow'], ['glow', 'هالة مضيئة', 'Glow'], ['dim', 'يخفت قليلاً', 'Dim'], ['underline', 'خط تحت النص', 'Underline']];
const ANIM_NAMES: [Anim, string, string][] = [['', 'بلا حركة', 'None'], ['fade-up', 'ظهور من الأسفل', 'Rise in'], ['fade', 'ظهور تدريجي', 'Fade in'], ['zoom', 'تكبير', 'Zoom in'], ['slide-start', 'انزلاق من البداية', 'Slide from start'], ['slide-end', 'انزلاق من النهاية', 'Slide from end']];

const TAGS: Record<string, [string, string]> = {
  section: ['قسم', 'Section'], header: ['الرأس', 'Header'], footer: ['التذييل', 'Footer'], nav: ['القائمة', 'Menu'], h1: ['عنوان رئيسي', 'Main heading'], h2: ['عنوان', 'Heading'], h3: ['عنوان فرعي', 'Subheading'],
  p: ['فقرة', 'Paragraph'], a: ['رابط', 'Link'], button: ['زر', 'Button'], img: ['صورة', 'Image'], div: ['صندوق', 'Box'], ul: ['قائمة', 'List'], li: ['عنصر قائمة', 'List item'], span: ['نص', 'Text'], form: ['نموذج', 'Form'], input: ['حقل', 'Field'],
};
// style properties that "copy style" carries from one element to another (layout and size stay with the element)
const COPYABLE = ['color', 'background-color', 'font-size', 'font-weight', 'font-family', 'letter-spacing', 'line-height', 'padding', 'border-radius', 'box-shadow', 'border', 'text-align', 'opacity'];
const CUSTOM_PROPS: [string, string, string][] = [['padding', 'المسافة الداخلية', 'Padding'], ['margin', 'الهامش الخارجي', 'Margin'], ['width', 'العرض', 'Width'], ['max-width', 'أقصى عرض', 'Max width'], ['height', 'الارتفاع', 'Height'], ['gap', 'المسافة بين العناصر', 'Gap'], ['font-size', 'حجم الخط', 'Font size'], ['line-height', 'ارتفاع السطر', 'Line height'], ['border-radius', 'الزوايا', 'Corners'], ['letter-spacing', 'تباعد الأحرف', 'Letter spacing']];
const SAFE_VAL = /^[-0-9.a-z%(), #]{1,60}$/i;
const STATE_NAMES: [State, string, string][] = [['hover', 'عند مرور المؤشر', 'On hover'], ['focus', 'عند التركيز بلوحة المفاتيح', 'On keyboard focus'], ['active', 'أثناء الضغط', 'While pressed']];
const MOVES: [string, string, string][] = [['none', 'بلا حركة', 'None'], ['translateY(-4px)', 'يرتفع قليلاً', 'Lift'], ['scale(1.05)', 'يكبر قليلاً', 'Grow'], ['scale(.97)', 'ينضغط قليلاً', 'Press in']];
const SPEEDS: [string, string, string][] = [['all .15s ease', 'سريع', 'Fast'], ['all .3s ease', 'متوسط', 'Medium'], ['all .6s ease', 'بطيء', 'Slow'], ['none', 'بلا انتقال', 'None']];
const STATE_PROPS = ['color', 'background-color', 'box-shadow', 'transform', 'border-color', 'opacity', 'text-decoration'];
const SIZES = ['14px', '15px', '16px', '17px', '18px'];
const newKey = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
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
  // more elements picked together with the main one (Shift-click in the preview, or the tick boxes in Layers)
  const [extra, setExtra] = useState<number[]>([]);
  const selRef = useRef<Picked | null>(null); selRef.current = sel;
  const working = useMemo(() => (ops.length ? applyOps(html, ops) : html), [html, ops]);
  // element numbers shift when elements are added, moved or removed, so a group pick is dropped then
  const shape = useMemo(() => (on ? parseTree(working).map((n) => n.name).join(',') : ''), [on, working]);
  useEffect(() => { setExtra([]); }, [shape]);
  const doc = useMemo(() => (on && working ? annotate(working) : ''), [on, working]);
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      const d = e.data as (Picked & { najmPick?: number }) | null;
      if (d && d.najmPick === 1) {
        const cur = selRef.current;
        if (d.add && cur && cur.nid !== d.nid) { setExtra((x) => (x.includes(d.nid) ? x.filter((n) => n !== d.nid) : [...x, d.nid].slice(0, 40))); return; }
        setSel(d); setExtra([]); setScrollY(Number(d.y) || 0);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [frame]);
  const sync = useCallback(() => { frame.current?.contentWindow?.postMessage({ najmPickMode: on, najmScroll: scrollY }, '*'); if (on && sel) setTimeout(() => frame.current?.contentWindow?.postMessage({ najmSelect: sel.nid }, '*'), 300); }, [on, frame, scrollY, sel]);
  const push = (op: Op, keepSel = true) => { setOps((x) => [...x, op]); setRedo([]); if (!keepSel) setSel(null); };
  const undo = () => setOps((x) => { if (!x.length) return x; setRedo((r) => [x[x.length - 1], ...r]); return x.slice(0, -1); });
  const again = () => setRedo((r) => { if (!r.length) return r; setOps((x) => [...x, r[0]]); return r.slice(1); });
  const reset = () => { setOps([]); setRedo([]); setSel(null); setExtra([]); };
  const select = (nid: number) => frame.current?.contentWindow?.postMessage({ najmSelect: nid }, '*');
  return { on, setOn, ops, working, doc, sel, setSel, push, undo, again, reset, redoCount: redo.length, sync, select, extra, setExtra };
}

export function StudioPanel({ studio, t, saving, note, onSave, onAsk, device = 'desktop' }: {
  studio: ReturnType<typeof useStudio>; t: (a: string, b: string) => string; saving: boolean; note: string;
  onSave: () => void; onAsk: (p: Picked) => void; device?: 'desktop' | 'tablet' | 'mobile';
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
  // on the desktop preview a change applies to every screen; on the tablet or phone preview it applies to that size and smaller only
  const [scope, setScope] = useState<'all' | 'tablet' | 'mobile'>('all');
  useEffect(() => { setScope(device === 'desktop' ? 'all' : device); }, [device]);
  const targets = sel ? [sel.nid, ...studio.extra.filter((n) => n !== sel.nid)] : [];
  const style = (st: StyleMap) => { for (const nid of targets) push(scope === 'all' ? { t: 'style', nid, style: st } : { t: 'rstyle', nid, bp: scope, key: newKey(), style: st }); };
  // interaction states: how the element looks on hover, keyboard focus or while pressed
  const [states, setStates] = useState(false); const [stt, setStt] = useState<State>('hover');
  const sstyle = (st: StyleMap) => { for (const nid of targets) push({ t: 'sstyle', nid, state: stt, key: newKey(), style: st }); };
  const gstyle = (target: GTarget, st: StyleMap) => push({ t: 'gstyle', target, style: st });
  const gv = (target: GTarget, prop: string) => globalValue(working, target, prop);
  const [copied, setCopied] = useState<StyleMap | null>(null);
  const [cProp, setCProp] = useState('padding'); const [cVal, setCVal] = useState(''); const [cErr, setCErr] = useState(false);
  const [lay, setLay] = useState(false);
  function copyStyle() { if (!sel) return; const st: StyleMap = {}; for (const k of COPYABLE) if (sel.style[k]) st[k] = sel.style[k]; setCopied(st); }
  function custom() { const v = cVal.trim(); if (!SAFE_VAL.test(v)) { setCErr(true); return; } setCErr(false); style({ [cProp]: v }); setCVal(''); }
  const label = (tag: string) => { const x = TAGS[tag]; return x ? t(x[0], x[1]) : tag; };
  // sections: drag to reorder, save one to the library, add a ready or saved one
  const [dragI, setDragI] = useState<number | null>(null); const [overI, setOverI] = useState<number | null>(null);
  const [adding, setAdding] = useState(false); const [saved, setSaved] = useState<Asset[] | null>(null);
  const [secMsg, setSecMsg] = useState(''); const [libImg, setLibImg] = useState(false);
  const [grad, setGrad] = useState<[string, string]>(['#6D28D9', '#F59E0B']);
  // saving a section: as a new component, or as another variant of one already in the library
  const [keepAsk, setKeepAsk] = useState<{ nid: number; name: string; into: string; variant: string } | null>(null);
  useEffect(() => { if ((adding || keepAsk) && saved === null) listAssets(['block']).then((x) => setSaved(x || [])); }, [adding, keepAsk, saved]);
  const comps = groupBlocks(saved || []);
  async function keepNow() {
    if (!keepAsk) return;
    const c = comps.find((x) => x.base === keepAsk.into);
    const name = c ? variantName(c.base, nextVariant(c.variants.map((v) => v.label), keepAsk.variant, t('ar', 'en') === 'ar')) : variantName(keepAsk.name);
    const k = keepAsk; setKeepAsk(null);
    await keep(k.nid, name);
  }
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
        <button role="tab" aria-selected={tab === 'colors'} className={tab === 'colors' ? 'on' : ''} onClick={() => setTab('colors')}><Palette size={14} />{t('الألوان والخطوط', 'Colours and fonts')}</button>
        <span className="stu-sp" />
        <button className="chip" onClick={studio.undo} disabled={!studio.ops.length} title={t('تراجع', 'Undo')} aria-label="undo"><Undo2 size={14} /></button>
        <button className="chip" onClick={studio.again} disabled={!studio.redoCount} title={t('إعادة', 'Redo')} aria-label="redo"><Redo2 size={14} /></button>
      </div>
      {tab === 'el' && (!sel ? <p className="muted stu-hint">{t('اضغط على أي عنصر في المعاينة لتعديله.', 'Click any element in the preview to edit it.')}</p> : (
        <div className="stu-el">
          <div className="stu-crumbs">{sel.chain.map((c, i) => <button key={c.nid} className={i === sel.chain.length - 1 ? 'on' : ''} onClick={() => studio.select(c.nid)}>{label(c.tag)}</button>)}</div>
          {sel.text && <small className="muted stu-txt" dir="auto">{sel.text}</small>}
          {studio.extra.length > 0 ? <div className="stu-multi"><MousePointerClick size={14} /><span>{t(`التنسيق يطبَّق على هذا العنصر و${studio.extra.length} عنصر آخر معه.`, `Style changes apply to this element and ${studio.extra.length} more.`)}</span><button className="chip" onClick={() => studio.setExtra([])}>{t('ألغِ التحديد المتعدد', 'Clear group')}</button></div>
            : <small className="muted">{t('لتحديد عدة عناصر معاً: اضغط عليها مع زر Shift، أو علّمها من تبويب «الطبقات».', 'To pick several elements: Shift-click them, or tick them in Layers.')}</small>}
          <div className="stu-scope" role="radiogroup" aria-label={t('أين يطبَّق التعديل', 'Where the change applies')}>
            <span>{t('يطبَّق على:', 'Applies to:')}</span>
            <button role="radio" aria-checked={scope === 'all'} className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}><Monitor size={13} />{t('كل الشاشات', 'All screens')}</button>
            <button role="radio" aria-checked={scope === 'tablet'} className={scope === 'tablet' ? 'on' : ''} onClick={() => setScope('tablet')}><Tablet size={13} />{t('التابلت والجوال', 'Tablet and phone')}</button>
            <button role="radio" aria-checked={scope === 'mobile'} className={scope === 'mobile' ? 'on' : ''} onClick={() => setScope('mobile')}><Smartphone size={13} />{t('الجوال فقط', 'Phone only')}</button>
          </div>
          {scope !== 'all' && <small className="muted">{t('غيّر حجم المعاينة من الأعلى لترى النتيجة على هذا الحجم. التعديلات هنا لا تغيّر شكل الكمبيوتر.', 'Switch the preview size above to see it at that size. Changes here leave the desktop look as it is.')}</small>}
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
          <button className="stu-more" onClick={() => setLay(!lay)} aria-expanded={lay}><LayoutGrid size={14} />{t('التخطيط والحجم', 'Layout and size')}</button>
          {lay && (
            <div className="stu-grid">
              <label>{t('طريقة العرض', 'Display')}<select value="" onChange={(e) => e.target.value && style({ display: e.target.value })}><option value="">{sel.style.display || '—'}</option><option value="block">{t('كتلة', 'Block')}</option><option value="flex">Flex</option><option value="grid">Grid</option><option value="inline-block">{t('ضمن السطر', 'Inline block')}</option></select></label>
              <label>{t('الاتجاه', 'Direction')}<select value="" onChange={(e) => e.target.value && style({ display: 'flex', 'flex-direction': e.target.value })}><option value="">—</option><option value="row">{t('أفقي', 'Row')}</option><option value="column">{t('عمودي', 'Column')}</option><option value="row-reverse">{t('أفقي معكوس', 'Row reversed')}</option></select></label>
              <label>{t('التوزيع', 'Justify')}<select value="" onChange={(e) => e.target.value && style({ 'justify-content': e.target.value })}><option value="">—</option><option value="flex-start">{t('بداية', 'Start')}</option><option value="center">{t('وسط', 'Centre')}</option><option value="flex-end">{t('نهاية', 'End')}</option><option value="space-between">{t('بينها مسافات', 'Space between')}</option><option value="space-around">{t('حولها مسافات', 'Space around')}</option></select></label>
              <label>{t('المحاذاة العمودية', 'Align')}<select value="" onChange={(e) => e.target.value && style({ 'align-items': e.target.value })}><option value="">—</option><option value="flex-start">{t('أعلى', 'Top')}</option><option value="center">{t('وسط', 'Centre')}</option><option value="flex-end">{t('أسفل', 'Bottom')}</option><option value="stretch">{t('تمدد', 'Stretch')}</option></select></label>
              <label>{t('المسافة بين العناصر', 'Gap')}<select value="" onChange={(e) => e.target.value && style({ gap: e.target.value })}><option value="">—</option>{['0', '8px', '16px', '24px', '40px', '64px'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
              <label>{t('أعمدة الشبكة', 'Grid columns')}<select value="" onChange={(e) => e.target.value && style({ display: 'grid', 'grid-template-columns': `repeat(${e.target.value}, minmax(0, 1fr))` })}><option value="">—</option>{['1', '2', '3', '4', '5', '6'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
              <label>{t('العرض', 'Width')}<select value="" onChange={(e) => e.target.value && style({ width: e.target.value })}><option value="">—</option>{['auto', '100%', '75%', '50%', 'fit-content'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
              <label>{t('أقصى عرض', 'Max width')}<select value="" onChange={(e) => e.target.value && style({ 'max-width': e.target.value })}><option value="">—</option>{['none', '480px', '720px', '960px', '1200px', '100%'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
              <label>{t('الارتفاع', 'Height')}<select value="" onChange={(e) => e.target.value && style({ height: e.target.value })}><option value="">—</option>{['auto', '200px', '320px', '480px', '60vh', '100vh'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            </div>)}
          <button className="stu-more" onClick={() => setStates(!states)} aria-expanded={states}><MousePointerClick size={14} />{t('حالات التفاعل والانتقال', 'Interaction states and transition')}</button>
          {states && (<>
            <div className="stu-scope" role="radiogroup" aria-label={t('الحالة', 'State')}>{STATE_NAMES.map(([k, ar, en]) => <button key={k} role="radio" aria-checked={stt === k} className={stt === k ? 'on' : ''} onClick={() => setStt(k)}>{t(ar, en)}</button>)}</div>
            <div className="stu-grid">
              {isText && <label>{t('لون النص', 'Text colour')}<input type="color" defaultValue="#000000" onChange={(e) => sstyle({ color: e.target.value })} /></label>}
              <label>{t('الخلفية', 'Background')}<input type="color" defaultValue="#ffffff" onChange={(e) => sstyle({ 'background-color': e.target.value })} /></label>
              <label>{t('لون الإطار', 'Border colour')}<input type="color" defaultValue="#000000" onChange={(e) => sstyle({ 'border-color': e.target.value })} /></label>
              <label>{t('الحركة', 'Movement')}<select value="" onChange={(e) => e.target.value && sstyle({ transform: e.target.value })}><option value="">—</option>{MOVES.map(([v, ar, en]) => <option key={v} value={v}>{t(ar, en)}</option>)}</select></label>
              <label>{t('الظل', 'Shadow')}<select value="" onChange={(e) => e.target.value && sstyle({ 'box-shadow': e.target.value })}><option value="">—</option>{SHADOWS.map(([v, ar, en]) => <option key={ar} value={v}>{t(ar, en)}</option>)}</select></label>
              <label>{t('الشفافية', 'Opacity')}<select value="" onChange={(e) => e.target.value && sstyle({ opacity: e.target.value })}><option value="">—</option>{['1', '0.85', '0.7', '0.5'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
              {isText && <label>{t('خط تحت النص', 'Underline')}<select value="" onChange={(e) => e.target.value && sstyle({ 'text-decoration': e.target.value })}><option value="">—</option><option value="underline">{t('نعم', 'Yes')}</option><option value="none">{t('لا', 'No')}</option></select></label>}
              <label>{t('سرعة الانتقال', 'Transition speed')}<select value="" onChange={(e) => e.target.value && style({ transition: e.target.value })}><option value="">—</option>{SPEEDS.map(([v, ar, en]) => <option key={v} value={v}>{t(ar, en)}</option>)}</select></label>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <small className="muted">{stt === 'hover' ? t('مرّر المؤشر فوق العنصر في المعاينة لترى النتيجة.', 'Move the pointer over the element in the preview to see it.') : stt === 'focus' ? t('يظهر عند الوصول إليه بزر Tab، ويساعد من يتصفح بلوحة المفاتيح.', 'Shows when reached with the Tab key, which helps keyboard users.') : t('يظهر أثناء الضغط على العنصر.', 'Shows while the element is pressed.')}</small>
              <button className="chip" onClick={() => sstyle(Object.fromEntries(STATE_PROPS.map((k) => [k, ''])))}>{t('أزل تأثيرات هذه الحالة', 'Clear this state')}</button>
            </div>
          </>)}
          <div className="stu-custom">
            <select value={cProp} onChange={(e) => setCProp(e.target.value)} aria-label={t('الخاصية', 'Property')}>{CUSTOM_PROPS.map(([k, ar, en]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select>
            <input value={cVal} dir="ltr" placeholder={sel.style[cProp] || '24px'} onChange={(e) => { setCVal(e.target.value); setCErr(false); }} onKeyDown={(e) => e.key === 'Enter' && custom()} aria-label={t('قيمة دقيقة', 'Exact value')} />
            <button className="chip" onClick={custom}>{t('طبّق', 'Apply')}</button>
            {cErr && <small className="err">{t('قيمة غير صالحة. مثال: 24px أو 2rem أو 50%.', 'Not a valid value. For example 24px, 2rem or 50%.')}</small>}
          </div>
          <div className="stu-acts">
            <button className="chip" onClick={copyStyle} title={t('انسخ تنسيق هذا العنصر', 'Copy this element’s style')} aria-label="copy style"><ClipboardCopy size={14} /></button>
            <button className="chip" disabled={!copied} onClick={() => copied && style(copied)} title={t('الصق التنسيق المنسوخ', 'Paste the copied style')} aria-label="paste style"><ClipboardPaste size={14} /></button>
            <button className="chip" onClick={() => push({ t: 'up', nid: sel.nid }, false)} title={t('حرّك للأعلى', 'Move up')} aria-label="up"><ArrowUp size={14} /></button>
            <button className="chip" onClick={() => push({ t: 'down', nid: sel.nid }, false)} title={t('حرّك للأسفل', 'Move down')} aria-label="down"><ArrowDown size={14} /></button>
            <button className="chip" onClick={() => push({ t: 'duplicate', nid: sel.nid }, false)} title={t('تكرار', 'Duplicate')} aria-label="duplicate"><Copy size={14} /></button>
            <button className="chip" onClick={() => (scope === 'all' ? push({ t: 'hide', nid: sel.nid }, false) : style({ display: 'none' }))} title={scope === 'all' ? t('إخفاء', 'Hide') : scope === 'mobile' ? t('إخفاء على الجوال', 'Hide on phones') : t('إخفاء على التابلت والجوال', 'Hide on tablets and phones')} aria-label="hide"><EyeOff size={14} /></button>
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
          <button className="chip" onClick={() => { setSecMsg(''); setKeepAsk({ nid: s.nid, name: s.label, into: '', variant: '' }); }} title={t('احفظه في مكتبتي', 'Save to my library')} aria-label="save"><Bookmark size={13} /></button>
          <button className="chip" disabled={i === 0} onClick={() => push({ t: 'up', nid: s.nid }, false)} aria-label="up"><ArrowUp size={13} /></button>
          <button className="chip" disabled={i === sections.length - 1} onClick={() => push({ t: 'down', nid: s.nid }, false)} aria-label="down"><ArrowDown size={13} /></button>
          <button className="chip" onClick={() => push({ t: s.hidden ? 'show' : 'hide', nid: s.nid }, false)} aria-label="hide">{s.hidden ? <Eye size={13} /> : <EyeOff size={13} />}</button>
        </li>))}{sections.length === 0 && <li className="muted">{t('لم أجد أقساماً واضحة في هذه الصفحة.', 'No clear sections found on this page.')}</li>}</ul>)}
      {tab === 'sections' && (<div className="stu-add">
        {keepAsk && (<div className="stu-keep">
          <b>{t('احفظ القسم في مكتبتك', 'Save the section to your library')}</b>
          <label>{t('احفظه كـ', 'Save it as')}
            <select value={keepAsk.into} onChange={(e) => setKeepAsk({ ...keepAsk, into: e.target.value })}>
              <option value="">{t('مكوّن جديد', 'A new component')}</option>
              {comps.map((c) => <option key={c.base} value={c.base}>{t('شكل آخر من: ', 'Another variant of: ') + c.base}</option>)}
            </select></label>
          {keepAsk.into
            ? <label>{t('اسم هذا الشكل', 'Name of this variant')}<input dir="auto" maxLength={45} value={keepAsk.variant} placeholder={t('مثال: داكن، مختصر', 'e.g. Dark, Short')} onChange={(e) => setKeepAsk({ ...keepAsk, variant: e.target.value })} /></label>
            : <label>{t('اسم المكوّن', 'Component name')}<input dir="auto" maxLength={70} value={keepAsk.name} onChange={(e) => setKeepAsk({ ...keepAsk, name: e.target.value })} /></label>}
          <div className="stu-blocks"><button className="btn btn-primary sm" onClick={keepNow}>{t('احفظ', 'Save')}</button><button className="btn btn-ghost sm" onClick={() => setKeepAsk(null)}>{t('إلغاء', 'Cancel')}</button></div>
        </div>)}
        {secMsg && <small className="muted">{secMsg}</small>}
        {!adding ? <button className="btn btn-ghost sm" onClick={() => setAdding(true)}><Plus size={14} />{t('أضف قسماً جاهزاً', 'Add a ready section')}</button> : (<>
          <b>{t('أقسام جاهزة', 'Ready sections')}</b>
          <div className="stu-blocks">{READY_BLOCKS.map((b) => <button key={b.id} className="chip" onClick={() => addBlock(b.html)}>{t(b.ar, b.en)}</button>)}</div>
          <b>{t('أقسامك المحفوظة', 'Your saved sections')}</b>
          <div className="stu-blocks">{saved === null ? <small className="muted">{t('جارٍ التحميل…', 'Loading…')}</small> : saved.length === 0 ? <small className="muted">{t('احفظ أي قسم بزر العلامة ليظهر هنا في كل مشاريعك.', 'Save any section with the bookmark button to reuse it in all your projects.')}</small>
            : comps.map((c) => c.variants.length === 1
              ? <button key={c.base} className="chip" dir="auto" onClick={() => c.variants[0].block.html && addBlock(c.variants[0].block.html)}>{c.variants[0].block.name}</button>
              : <span key={c.base} className="stu-comp" dir="auto"><em>{c.base}</em>{c.variants.map((v) => <button key={v.block.id} className="chip" dir="auto" onClick={() => v.block.html && addBlock(v.block.html)}>{v.label || t('الأصل', 'Original')}</button>)}</span>)}</div>
          <button className="btn btn-ghost sm" onClick={() => setAdding(false)}>{t('إغلاق', 'Close')}</button>
        </>)}
      </div>)}
      {libImg && sel && <LibraryPicker kinds={['image', 'logo']} t={t} onClose={() => setLibImg(false)} onPick={(a) => { setLibImg(false); if (a.url) push({ t: 'src', nid: sel.nid, url: a.url }); }} />}
      {tab === 'layers' && <small className="muted stu-hint">{sel ? t('علّم المربع بجانب أي عنصر ليتغيّر تنسيقه مع العنصر المحدد.', 'Tick the box beside any element to style it together with the selected one.') : t('اختر عنصراً، ثم علّم غيره ليتغيّر تنسيقها معاً.', 'Pick an element, then tick others to style them together.')}</small>}
      {tab === 'layers' && (<ul className="stu-layers">{layers.map((l) => (
        <li key={l.nid} style={{ paddingInlineStart: 6 + l.d * 12 }} className={sel?.nid === l.nid ? 'on' : studio.extra.includes(l.nid) ? 'grp' : ''}>
          {sel && sel.nid !== l.nid && <input type="checkbox" checked={studio.extra.includes(l.nid)} onChange={(e) => studio.setExtra((x) => (e.target.checked ? [...x, l.nid].slice(0, 40) : x.filter((n) => n !== l.nid)))} aria-label={t('أضفه إلى التحديد', 'Add to the selection')} />}
          <button onClick={() => { studio.select(l.nid); setTab('el'); }}><b>{label(l.tag)}</b>{l.hint && <span dir="auto"> · {l.hint}</span>}</button>
        </li>))}</ul>)}
      {tab === 'colors' && (<div className="stu-global">
        <b><Type size={14} />{t('الخطوط والأنماط العامة للموقع', 'Site-wide fonts and styles')}</b>
        <div className="stu-grid">
          <label>{t('خط الموقع', 'Site font')}<select value={gv('body', 'font-family')} onChange={(e) => e.target.value && gstyle('body', { 'font-family': e.target.value })}><option value="">—</option>{FONTS.filter(([v]) => v !== 'inherit').map(([v, n]) => <option key={n} value={v}>{n}</option>)}</select></label>
          <label>{t('خط العناوين', 'Headings font')}<select value={gv('headings', 'font-family')} onChange={(e) => e.target.value && gstyle('headings', { 'font-family': e.target.value })}><option value="">—</option>{FONTS.map(([v, n]) => <option key={n} value={v}>{n}</option>)}</select></label>
          <label>{t('حجم النص الأساسي', 'Base text size')}<select value={gv('body', 'font-size')} onChange={(e) => e.target.value && gstyle('body', { 'font-size': e.target.value })}><option value="">—</option>{SIZES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>{t('ارتفاع السطر', 'Line height')}<select value={gv('body', 'line-height')} onChange={(e) => e.target.value && gstyle('body', { 'line-height': e.target.value })}><option value="">—</option>{['1.4', '1.6', '1.8', '2'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>{t('زوايا الأزرار', 'Button corners')}<select value={gv('buttons', 'border-radius')} onChange={(e) => e.target.value && gstyle('buttons', { 'border-radius': e.target.value })}><option value="">—</option>{['0', '6px', '12px', '999px'].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>{t('لون الروابط', 'Link colour')}<input type="color" defaultValue="#1d4ed8" onChange={(e) => gstyle('links', { color: e.target.value })} /></label>
        </div>
        <small className="muted">{t('تطبَّق على الصفحة كلها كقاعدة، وتبقى التنسيقات الخاصة بكل عنصر كما هي.', 'These apply to the whole page as a base; styles set on single elements stay as they are.')}</small>
      </div>)}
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
