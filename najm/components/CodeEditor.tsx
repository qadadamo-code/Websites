'use client';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Sparkles, Wand2, Bug, X, Copy } from 'lucide-react';
import { useUI } from '@/components/providers';
import { ACTION_CREDITS } from '@/lib/models';
import { complete, type Completion } from '@/lib/codeComplete';

// A light code editor with no extra packages: line numbers, a light syntax colouring layer under the text,
// Tab and Shift+Tab indentation, keeping the indent on Enter, Ctrl/Cmd+S to save, find and replace (Ctrl/Cmd+F, Ctrl/Cmd+H)
// with case and pattern options, closing brackets, quotes and HTML tags as you type, and suggestions while typing
// (HTML tags, attributes and the page's own class names, CSS properties and values, JavaScript names; Ctrl+Space opens them).

type Lang = 'html' | 'css' | 'js' | 'json' | 'text';
export const langOf = (path: string): Lang => { const e = path.slice(path.lastIndexOf('.') + 1); return e === 'html' || e === 'svg' || e === 'xml' ? 'html' : e === 'css' ? 'css' : e === 'js' ? 'js' : e === 'json' ? 'json' : 'text'; };

const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
/** Every match of the search in the code, as [start, end] pairs. A bad pattern finds nothing. */
function findAll(code: string, q: string, cs: boolean, rx: boolean): [number, number][] {
  if (!q) return [];
  let re: RegExp;
  try { re = new RegExp(rx ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi'); } catch { return []; }
  const out: [number, number][] = []; let m: RegExpExecArray | null;
  while ((m = re.exec(code)) && out.length < 5000) { if (!m[0]) { re.lastIndex++; continue; } out.push([m.index, m.index + m[0].length]); }
  return out;
}
const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string));
function paint(code: string, lang: Lang) {
  if (code.length > 250_000 || lang === 'text') return esc(code);
  const rules: [RegExp, string][] = lang === 'html'
    ? [[/<!--[\s\S]*?-->/g, 'c'], [/<\/?[a-zA-Z][\w:-]*|\/?>/g, 't'], [/\s[\w:-]+(?==)/g, 'a'], [/"[^"]*"|'[^']*'/g, 's']]
    : lang === 'css'
      ? [[/\/\*[\s\S]*?\*\//g, 'c'], [/"[^"]*"|'[^']*'/g, 's'], [/[\w-]+(?=\s*:)/g, 'a'], [/#[0-9a-fA-F]{3,8}\b|\b\d+(\.\d+)?(px|rem|em|%|vh|vw|s|ms)?\b/g, 'n']]
      : [[/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, 'c'], [/`(?:\\[\s\S]|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, 's'], [/\b(const|let|var|function|return|if|else|for|while|of|in|new|class|import|export|from|async|await|try|catch|throw|true|false|null|undefined|this)\b/g, 't'], [/\b\d+(\.\d+)?\b/g, 'n']];
  // mark every match once, earliest rule wins where they overlap
  const marks: { s: number; e: number; k: string }[] = [];
  for (const [re, k] of rules) { re.lastIndex = 0; let m: RegExpExecArray | null; while ((m = re.exec(code))) { if (!m[0]) { re.lastIndex++; continue; } const s = m.index, e = s + m[0].length; if (!marks.some((x) => s < x.e && e > x.s)) marks.push({ s, e, k }); } }
  marks.sort((a, b) => a.s - b.s);
  let out = '', at = 0;
  for (const x of marks) { out += esc(code.slice(at, x.s)) + `<i class="ck-${x.k}">${esc(code.slice(x.s, x.e))}</i>`; at = x.e; }
  return out + esc(code.slice(at));
}

type AiMode = 'explain' | 'refactor' | 'bugs';
type AiState = { mode: AiMode; busy: boolean; range: [number, number]; base: string; note?: string; code?: string | null; err?: string };

/** `assist` is the project id: with it, Najm can explain the selected code (or the whole file), suggest a cleaner version, or look for bugs. */
export function CodeEditor({ value, onChange, onSave, path = 'index.html', readOnly = false, height = 460, assist }: { value: string; onChange: (v: string) => void; onSave?: () => void; path?: string; readOnly?: boolean; height?: number; assist?: string }) {
  const { t, lang: ui } = useUI();
  const [sel, setSel] = useState<[number, number]>([0, 0]);
  const [ai, setAi] = useState<AiState | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null), pre = useRef<HTMLPreElement>(null), nums = useRef<HTMLDivElement>(null), fq = useRef<HTMLInputElement>(null);
  const lang = langOf(path);
  const lines = useMemo(() => value.split('\n').length, [value]);
  const html = useMemo(() => paint(value, lang) + '\n', [value, lang]);
  const [find, setFind] = useState<null | { q: string; r: string; cs: boolean; rx: boolean; rep: boolean; at: number }>(null);
  const hits = useMemo(() => (find ? findAll(value, find.q, find.cs, find.rx) : []), [value, find]);
  const [ac, setAc] = useState<(Completion & { at: number; top: number; left: number }) | null>(null);
  /** Open (or close) the suggestion list for the cursor, placed under it. */
  function suggest(code: string, pos: number, force = false) {
    const el = ta.current; const c = readOnly || !el ? null : complete(code, pos, lang, force);
    if (!c || !el) { setAc(null); return; }
    const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || 20;
    const before = code.slice(0, c.from), row = before.split('\n').length - 1, col = c.from - (before.lastIndexOf('\n') + 1);
    let cw = 7.8; try { const cx = document.createElement('canvas').getContext('2d'); if (cx) { cx.font = cs.font; cw = cx.measureText('MMMMMMMMMM').width / 10 || cw; } } catch { /* keep the guess */ }
    const pad = parseFloat(cs.paddingTop) || 12;
    setAc({ ...c, at: 0, top: pad + (row + 1) * lh - el.scrollTop + 2, left: Math.max(4, Math.min(el.clientWidth - 230, pad + col * cw - el.scrollLeft)) });
  }
  function accept(i = ac?.at ?? 0) {
    if (!ac) return; const it = ac.items[i]; if (!it) return;
    const v = value, next = v.slice(0, ac.from) + it.insert + v.slice(ac.to), at = ac.from + (it.caret ?? it.insert.length);
    setAc(null); edit(next, at);
  }
  useEffect(() => { sync(); });
  function sync() { if (!ta.current) return; if (pre.current) { pre.current.scrollTop = ta.current.scrollTop; pre.current.scrollLeft = ta.current.scrollLeft; } if (nums.current) nums.current.scrollTop = ta.current.scrollTop; }
  function edit(next: string, selS: number, selE = selS) { onChange(next); requestAnimationFrame(() => { if (ta.current) { ta.current.selectionStart = selS; ta.current.selectionEnd = selE; } }); }
  /** Select one match in the text box and scroll it into view, keeping the cursor in the search box. */
  function show(k: number) {
    if (!hits.length || !ta.current || !find) return;
    const n = ((k % hits.length) + hits.length) % hits.length, [s, e] = hits[n], el = ta.current;
    setFind({ ...find, at: n });
    el.setSelectionRange(s, e);
    const line = value.slice(0, s).split('\n').length - 1, lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.scrollTop = Math.max(0, line * lh - el.clientHeight / 2); sync();
  }
  function openFind(rep: boolean) {
    const el = ta.current, sel = el ? value.slice(el.selectionStart, el.selectionEnd) : '';
    setFind((f) => ({ q: sel && !sel.includes('\n') ? sel : f?.q || '', r: f?.r || '', cs: f?.cs || false, rx: f?.rx || false, rep: rep || !!f?.rep, at: 0 }));
    requestAnimationFrame(() => { fq.current?.focus(); fq.current?.select(); });
  }
  function replaceOne() {
    if (!find || readOnly || !hits.length) return;
    const [s, e] = hits[Math.min(find.at, hits.length - 1)];
    let rep = find.r;
    if (find.rx) { try { rep = value.slice(s, e).replace(new RegExp(find.q, find.cs ? '' : 'i'), find.r); } catch { /* keep as typed */ } }
    onChange(value.slice(0, s) + rep + value.slice(e));
  }
  function replaceAll() {
    if (!find || readOnly || !hits.length) return;
    try { onChange(value.replace(new RegExp(find.rx ? find.q : find.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), find.cs ? 'g' : 'gi'), find.rx ? find.r : find.r.replace(/\$/g, '$$$$'))); } catch { /* bad pattern */ }
  }
  function track() { if (ta.current) setSel([ta.current.selectionStart, ta.current.selectionEnd]); }
  async function runAi(mode: AiMode) {
    if (!assist || ai?.busy) return;
    const whole = sel[0] === sel[1] || sel[1] > value.length;
    const range: [number, number] = whole ? [0, value.length] : [sel[0], sel[1]];
    const piece = value.slice(range[0], range[1]);
    if (piece.trim().length < 3) { setAi({ mode, busy: false, range, base: value, err: t('حدّد جزءاً من الكود أولاً، أو اترك التحديد فارغاً ليقرأ نجم الملف كله.', 'Select some code first, or leave nothing selected so Najm reads the whole file.') }); return; }
    setAi({ mode, busy: true, range, base: value });
    const r = await fetch('/api/code-ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: assist, mode, code: piece, path, lang, whole, ui }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) {
      const e = j?.error;
      const err = e === 'NO_CREDITS' ? t('رصيد النجوم لا يكفي لهذا الطلب.', 'Not enough stars for this.') : e === 'PLAN_REQUIRED' ? t('مساعد الكود متاح في الباقات المدفوعة.', 'The code assistant is part of paid plans.')
        : e === 'EDIT_ONLY' ? t('صلاحيتك في هذا المشروع لا تسمح بتعديل الكود.', 'Your role on this project cannot edit code.') : e === 'TOO_LARGE' ? t('الجزء أكبر من الحد. حدّد جزءاً أصغر من الكود.', 'That is too much code. Select a smaller part.')
        : e === 'RATE' ? t('طلبات كثيرة في دقيقة واحدة. انتظر قليلاً.', 'Too many requests in a minute. Wait a moment.') : e === 'PAUSED' ? t('المساعد متوقف مؤقتاً لأعمال صيانة.', 'The assistant is paused for maintenance.')
        : t('تعذّر الرد الآن، ولم يُخصم شيء. حاول مرة أخرى.', 'No answer right now, and nothing was charged. Try again.');
      setAi({ mode, busy: false, range, base: value, err }); return;
    }
    setAi({ mode, busy: false, range, base: value, note: String(j.note || ''), code: j.code || null });
  }
  function applyAi() {
    if (!ai?.code) return;
    if (value !== ai.base) { setAi({ ...ai, err: t('تغيّر الكود بعد الطلب، فلم أستبدل شيئاً. أعد الطلب على الكود الحالي.', 'The code changed after you asked, so nothing was replaced. Ask again on the current code.') }); return; }
    const next = value.slice(0, ai.range[0]) + ai.code + value.slice(ai.range[1]);
    setAi(null); edit(next, ai.range[0], ai.range[0] + ai.code.length);
  }
  const selLines = sel[0] !== sel[1] ? value.slice(sel[0], sel[1]).split('\n').length : 0;
  function key(e: KeyboardEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget, s = el.selectionStart, en = el.selectionEnd, v = el.value, mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); onSave?.(); return; }
    if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(false); return; }
    if (mod && e.key.toLowerCase() === 'h') { e.preventDefault(); openFind(true); return; }
    if (ac) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = ac.items.length; setAc({ ...ac, at: (ac.at + (e.key === 'ArrowDown' ? 1 : -1) + n) % n }); return; }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !mod) { e.preventDefault(); accept(); return; }
      if (e.key === 'Escape') { e.preventDefault(); setAc(null); return; }
    }
    if (mod && e.key === ' ') { e.preventDefault(); suggest(v, s, true); return; }
    if (e.key === 'Escape' && find) { e.preventDefault(); setFind(null); return; }
    if (readOnly) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      if (s === en && !e.shiftKey) return edit(v.slice(0, s) + '  ' + v.slice(en), s + 2);
      const block = v.slice(ls, en), changed = e.shiftKey ? block.replace(/^ {1,2}/gm, '') : block.replace(/^/gm, '  ');
      return edit(v.slice(0, ls) + changed + v.slice(en), s === en ? Math.max(ls, s + (changed.length - block.length)) : ls, ls + changed.length);
    }
    if (e.key === 'Enter' && !e.shiftKey && !mod) {
      e.preventDefault();
      const ls = v.lastIndexOf('\n', s - 1) + 1, indent = (v.slice(ls, s).match(/^\s*/) || [''])[0];
      // between a pair like {} or <div></div>: open an indented line and put the closing part on the next one
      if (s === en && (/[{([]$/.test(v.slice(ls, s)) && /^[})\]]/.test(v.slice(s)) || /<[a-zA-Z][^<>]*>$/.test(v.slice(ls, s)) && /^<\//.test(v.slice(s)))) {
        const mid = '\n' + indent + '  ', end = '\n' + indent;
        return edit(v.slice(0, s) + mid + end + v.slice(en), s + mid.length);
      }
      const extra = /[{([>]\s*$/.test(v.slice(ls, s)) && !/<\/[^>]*>\s*$/.test(v.slice(ls, s)) ? '  ' : '';
      return edit(v.slice(0, s) + '\n' + indent + extra + v.slice(en), s + 1 + indent.length + extra.length);
    }
    if (mod || e.altKey || lang === 'text') return;
    // typing the closing half when it is already the next character just steps over it
    if ((e.key === ')' || e.key === ']' || e.key === '}' || e.key === '"' || e.key === "'" || e.key === '`') && s === en && v[s] === e.key) { e.preventDefault(); return edit(v, s + 1); }
    if (PAIRS[e.key] && !(lang === 'html' && e.key === '`')) {
      const quote = e.key === '"' || e.key === "'" || e.key === '`';
      if (s !== en) { e.preventDefault(); return edit(v.slice(0, s) + e.key + v.slice(s, en) + PAIRS[e.key] + v.slice(en), s + 1, en + 1); }
      // a quote is paired only where a new string can start (not inside a word such as don't)
      if (quote && /[\w؀-ۿ]$/.test(v.slice(0, s))) return;
      if (/^[\w؀-ۿ]/.test(v.slice(s))) return;
      e.preventDefault(); return edit(v.slice(0, s) + e.key + PAIRS[e.key] + v.slice(en), s + 1);
    }
    if (e.key === 'Backspace' && s === en && s > 0 && PAIRS[v[s - 1]] && v[s] === PAIRS[v[s - 1]]) { e.preventDefault(); return edit(v.slice(0, s - 1) + v.slice(s + 1), s - 1); }
    // HTML: close the tag that was just opened, <div> becomes <div>|</div>
    if (lang === 'html' && e.key === '>' && s === en) {
      const m = v.slice(Math.max(0, s - 200), s).match(/<([a-zA-Z][\w-]*)(\s[^<>]*)?$/);
      if (m && !VOID.test(m[1]) && !/\/\s*$/.test(m[2] || '') && !v.slice(s).startsWith('</' + m[1])) { e.preventDefault(); return edit(v.slice(0, s) + '></' + m[1] + '>' + v.slice(en), s + 1); }
    }
  }
  return (
    <div className="ce-box">
      {find && (
        <div className="ce-find" dir="ltr" role="search">
          <input ref={fq} value={find.q} placeholder="Find / بحث" aria-label="Find" spellCheck={false}
            onChange={(e) => setFind({ ...find, q: e.target.value, at: 0 })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); show(find.at + (e.shiftKey ? -1 : 1)); } if (e.key === 'Escape') { setFind(null); ta.current?.focus(); } }} />
          <span className="ce-cnt">{find.q ? (hits.length ? `${Math.min(find.at + 1, hits.length)}/${hits.length}` : '0') : ''}</span>
          <button type="button" onClick={() => show(find.at - 1)} title="Previous (Shift+Enter)" aria-label="Previous">↑</button>
          <button type="button" onClick={() => show(find.at + 1)} title="Next (Enter)" aria-label="Next">↓</button>
          <button type="button" className={find.cs ? 'on' : ''} onClick={() => setFind({ ...find, cs: !find.cs, at: 0 })} title="Match case / حالة الأحرف" aria-pressed={find.cs}>Aa</button>
          <button type="button" className={find.rx ? 'on' : ''} onClick={() => setFind({ ...find, rx: !find.rx, at: 0 })} title="Regular expression / نمط" aria-pressed={find.rx}>.*</button>
          {!readOnly && <button type="button" className={find.rep ? 'on' : ''} onClick={() => setFind({ ...find, rep: !find.rep })} title="Replace / استبدال" aria-pressed={find.rep}>⇄</button>}
          <button type="button" onClick={() => { setFind(null); ta.current?.focus(); }} title="Close (Esc)" aria-label="Close">×</button>
          {find.rep && !readOnly && (
            <div className="ce-rep">
              <input value={find.r} placeholder="Replace / استبدل بـ" aria-label="Replace" spellCheck={false} onChange={(e) => setFind({ ...find, r: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } }} />
              <button type="button" onClick={replaceOne} disabled={!hits.length}>Replace</button>
              <button type="button" onClick={replaceAll} disabled={!hits.length}>All ({hits.length})</button>
            </div>)}
        </div>)}
      <div className="ce" style={{ height }} dir="ltr">
        <div className="ce-n" ref={nums} aria-hidden>{Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}</div>
        <div className="ce-w">
          <pre className="ce-p" ref={pre} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />
          <textarea ref={ta} className="ce-t" value={value} readOnly={readOnly} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off"
            onChange={(e) => { onChange(e.target.value); const el = e.target; if (el.selectionStart === el.selectionEnd) suggest(el.value, el.selectionStart); else setAc(null); }} onScroll={() => { sync(); setAc(null); }} onKeyDown={key} onSelect={track} onMouseDown={() => setAc(null)} onBlur={() => setTimeout(() => setAc(null), 150)} aria-label={path}
            aria-autocomplete="list" aria-controls={ac ? 'ce-ac' : undefined} aria-activedescendant={ac ? `ce-ac-${ac.at}` : undefined} />
          {ac && (
            <ul className="ce-ac" id="ce-ac" role="listbox" style={{ top: ac.top, left: ac.left }}>
              {ac.items.map((it, i) => <li key={it.label + i} id={`ce-ac-${i}`} role="option" aria-selected={i === ac.at} className={i === ac.at ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); accept(i); }}><span>{it.label}</span><small>{it.kind}</small></li>)}
            </ul>)}
        </div>
      </div>
      {assist && !readOnly && (
        <div className="ce-ai">
          <div className="ce-ai-bar">
            <span className="ce-ai-scope">{selLines ? t(`نجم على الجزء المحدد (${selLines} سطر)`, `Najm on the selection (${selLines} lines)`) : t('نجم على الملف كله', 'Najm on the whole file')}</span>
            <button type="button" onClick={() => runAi('explain')} disabled={!!ai?.busy} title={t(`${ACTION_CREDITS.chat} نجمة`, `${ACTION_CREDITS.chat} stars`)}><Sparkles size={13} />{t('اشرح الكود', 'Explain')}</button>
            <button type="button" onClick={() => runAi('refactor')} disabled={!!ai?.busy} title={t(`${ACTION_CREDITS.ask} نجمة`, `${ACTION_CREDITS.ask} stars`)}><Wand2 size={13} />{t('حسّن الكود', 'Refactor')}</button>
            <button type="button" onClick={() => runAi('bugs')} disabled={!!ai?.busy} title={t(`${ACTION_CREDITS.ask} نجمة`, `${ACTION_CREDITS.ask} stars`)}><Bug size={13} />{t('ابحث عن الأخطاء', 'Find bugs')}</button>
            <span className="ce-ai-cost">{t(`الشرح ${ACTION_CREDITS.chat} نجمة، والتحسين والفحص ${ACTION_CREDITS.ask}`, `Explain ${ACTION_CREDITS.chat} stars, refactor and bugs ${ACTION_CREDITS.ask}`)}</span>
          </div>
          {ai && (
            <div className="ce-ai-out" role="status">
              <button type="button" className="ce-ai-x" onClick={() => setAi(null)} aria-label={t('إغلاق', 'Close')}><X size={14} /></button>
              {ai.busy ? <p className="muted">{t('نجم يقرأ الكود…', 'Najm is reading the code…')}</p> : (<>
                {ai.err && <p className="ce-ai-err">{ai.err}</p>}
                {ai.note && <div className="ce-ai-note" dir="auto">{ai.note}</div>}
                {ai.code && (<>
                  <div className="ce-ai-h">{t('النسخة المقترحة (لم تُطبَّق بعد)', 'Suggested version (not applied yet)')}</div>
                  <pre className="ce-ai-code" dir="ltr">{ai.code}</pre>
                  <div className="ce-ai-acts">
                    <button type="button" className="go" onClick={applyAi}>{ai.range[0] === 0 && ai.range[1] === ai.base.length ? t('استبدل الملف بها', 'Replace the file') : t('استبدل الجزء المحدد بها', 'Replace the selection')}</button>
                    <button type="button" onClick={() => navigator.clipboard?.writeText(ai.code || '')}><Copy size={13} />{t('انسخ', 'Copy')}</button>
                    <span className="muted">{t('الاستبدال يغيّر المحرر فقط، ولا يُحفظ حتى تضغط حفظ.', 'Replacing changes the editor only. Nothing is saved until you press Save.')}</span>
                  </div>
                </>)}
              </>)}
            </div>)}
        </div>)}
    </div>
  );
}
