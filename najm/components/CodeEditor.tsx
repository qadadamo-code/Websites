'use client';
import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';

// A light code editor with no extra packages: line numbers, a light syntax colouring layer under the text,
// Tab and Shift+Tab indentation, keeping the indent on Enter, and Ctrl/Cmd+S to save.

type Lang = 'html' | 'css' | 'js' | 'json' | 'text';
export const langOf = (path: string): Lang => { const e = path.slice(path.lastIndexOf('.') + 1); return e === 'html' || e === 'svg' || e === 'xml' ? 'html' : e === 'css' ? 'css' : e === 'js' ? 'js' : e === 'json' ? 'json' : 'text'; };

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

export function CodeEditor({ value, onChange, onSave, path = 'index.html', readOnly = false, height = 460 }: { value: string; onChange: (v: string) => void; onSave?: () => void; path?: string; readOnly?: boolean; height?: number }) {
  const ta = useRef<HTMLTextAreaElement>(null), pre = useRef<HTMLPreElement>(null), nums = useRef<HTMLDivElement>(null);
  const lang = langOf(path);
  const lines = useMemo(() => value.split('\n').length, [value]);
  const html = useMemo(() => paint(value, lang) + '\n', [value, lang]);
  useEffect(() => { sync(); });
  function sync() { if (!ta.current) return; if (pre.current) { pre.current.scrollTop = ta.current.scrollTop; pre.current.scrollLeft = ta.current.scrollLeft; } if (nums.current) nums.current.scrollTop = ta.current.scrollTop; }
  function edit(next: string, selS: number, selE = selS) { onChange(next); requestAnimationFrame(() => { if (ta.current) { ta.current.selectionStart = selS; ta.current.selectionEnd = selE; } }); }
  function key(e: KeyboardEvent<HTMLTextAreaElement>) {
    const el = e.currentTarget, s = el.selectionStart, en = el.selectionEnd, v = el.value;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); onSave?.(); return; }
    if (readOnly) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      if (s === en && !e.shiftKey) return edit(v.slice(0, s) + '  ' + v.slice(en), s + 2);
      const block = v.slice(ls, en), changed = e.shiftKey ? block.replace(/^ {1,2}/gm, '') : block.replace(/^/gm, '  ');
      return edit(v.slice(0, ls) + changed + v.slice(en), s === en ? Math.max(ls, s + (changed.length - block.length)) : ls, ls + changed.length);
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const ls = v.lastIndexOf('\n', s - 1) + 1, indent = (v.slice(ls, s).match(/^\s*/) || [''])[0];
      const extra = /[{([>]\s*$/.test(v.slice(ls, s)) && !/<\/[^>]*>\s*$/.test(v.slice(ls, s)) ? '  ' : '';
      return edit(v.slice(0, s) + '\n' + indent + extra + v.slice(en), s + 1 + indent.length + extra.length);
    }
  }
  return (
    <div className="ce" style={{ height }} dir="ltr">
      <div className="ce-n" ref={nums} aria-hidden>{Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}</div>
      <div className="ce-w">
        <pre className="ce-p" ref={pre} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />
        <textarea ref={ta} className="ce-t" value={value} readOnly={readOnly} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off"
          onChange={(e) => onChange(e.target.value)} onScroll={sync} onKeyDown={key} aria-label={path} />
      </div>
    </div>
  );
}
