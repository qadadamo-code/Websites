// Formatting and quick checks for the code editor, with no extra packages. Formatting is conservative:
// it only re-indents and never changes what the code does (pre, textarea, script and style bodies in HTML stay as they are).

export type Issue = { line: number; level: 'error' | 'warn'; ar: string; en: string };

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param', '!doctype']);
// containers get their own lines; text-level elements (p, headings, li, td, buttons…) stay on one line with their content
const BLOCK = /^(html|head|body|header|footer|main|nav|section|article|aside|div|ul|ol|table|thead|tbody|tfoot|tr|form|fieldset|figure|dl|blockquote|details|select|meta|link|noscript|template|picture|video|audio)$/;

export function formatJson(code: string): string { return JSON.stringify(JSON.parse(code), null, 2) + '\n'; }

export function formatCss(code: string): string {
  let out = '', depth = 0, i = 0, str = '';
  const pad = () => '  '.repeat(Math.max(0, depth));
  const src = code.replace(/\r\n/g, '\n');
  while (i < src.length) {
    const c = src[i];
    if (str) { out += c; if (c === str && src[i - 1] !== '\\') str = ''; i++; continue; }
    if (c === '"' || c === "'") { str = c; out += c; i++; continue; }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; out += src.slice(i, end); i = end; continue; }
    if (c === '{') { out = out.replace(/\s+$/, '') + ' {\n'; depth++; out += pad(); i++; while (/\s/.test(src[i] || '')) i++; continue; }
    if (c === '}') { depth--; out = out.replace(/\s+$/, '') + '\n' + pad() + '}\n' + pad(); i++; while (/\s/.test(src[i] || '')) i++; continue; }
    if (c === ';') { out += ';\n' + pad(); i++; while (/\s/.test(src[i] || '')) i++; continue; }
    if (c === '\n') { if (!/\s$/.test(out)) out += ' '; i++; continue; }
    out += c; i++;
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** Puts block-level tags on their own lines with two-space indentation. Inline content and raw blocks are kept. */
export function formatHtml(code: string): string {
  const raw: string[] = [];
  // keep raw blocks exactly as they are
  const held = code.replace(/<(pre|textarea|script|style|svg)\b[\s\S]*?<\/\1\s*>/gi, (m) => { raw.push(m); return `\u0000${raw.length - 1}\u0000`; });
  const tokens = held.split(/(<[^>]+>)/g).filter((x) => x !== '');
  const out: string[] = []; let depth = 0; let line = '';
  const flush = () => { if (line.trim()) out.push('  '.repeat(Math.max(0, depth)) + line.trim()); line = ''; };
  for (const tk of tokens) {
    const m = /^<\s*(\/)?\s*([a-zA-Z!][\w:-]*)/.exec(tk);
    const name = m ? m[2].toLowerCase() : '';
    if (!m || !BLOCK.test(name) && name !== '!doctype') { line += tk.replace(/\s+/g, ' '); continue; }
    flush();
    if (m[1]) { depth--; out.push('  '.repeat(Math.max(0, depth)) + tk); continue; }
    out.push('  '.repeat(Math.max(0, depth)) + tk);
    if (!VOID.has(name) && !/\/>$/.test(tk)) depth++;
  }
  flush();
  return out.join('\n').replace(/\u0000(\d+)\u0000/g, (_m, n) => raw[Number(n)]) + '\n';
}

export function formatCode(code: string, lang: string): string {
  if (lang === 'json') return formatJson(code);
  if (lang === 'css') return formatCss(code);
  if (lang === 'html') return formatHtml(code);
  return code;
}

const lineAt = (code: string, i: number) => code.slice(0, i).split('\n').length;

/** Quick checks: syntax errors, unclosed tags, repeated ids, missing alt text, missing page title, unsafe links. */
export function checkCode(code: string, lang: string): Issue[] {
  const out: Issue[] = [];
  if (lang === 'json') { try { JSON.parse(code); } catch (e) { out.push({ line: 1, level: 'error', ar: 'ملف JSON غير صالح: ' + (e as Error).message, en: 'Invalid JSON: ' + (e as Error).message }); } return out; }
  if (lang === 'js') { try { new Function(code); } catch (e) { out.push({ line: 1, level: 'error', ar: 'خطأ في كتابة الكود: ' + (e as Error).message, en: 'Syntax error: ' + (e as Error).message }); } return out; }
  if (lang === 'css') {
    let d = 0; for (let i = 0; i < code.length; i++) { if (code[i] === '{') d++; if (code[i] === '}') { d--; if (d < 0) { out.push({ line: lineAt(code, i), level: 'error', ar: 'قوس إغلاق } زائد', en: 'Extra closing }' }); d = 0; } } }
    if (d > 0) out.push({ line: lineAt(code, code.length), level: 'error', ar: `${d} قوس { لم يُغلق`, en: `${d} unclosed {` });
    return out;
  }
  if (lang !== 'html') return out;
  // scripts must parse
  for (const m of code.matchAll(/<script\b(?![^>]*\bsrc=)(?![^>]*type=["']?(?:application\/(?:ld\+)?json|text\/template))[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { new Function(m[1]); } catch (e) { out.push({ line: lineAt(code, m.index || 0), level: 'error', ar: 'سكربت فيه خطأ: ' + (e as Error).message, en: 'Script error: ' + (e as Error).message }); }
  }
  // unclosed or stray tags (outside raw blocks)
  const body = code.replace(/<(pre|textarea|script|style|svg)\b[\s\S]*?<\/\1\s*>/gi, (m) => m.replace(/[^\n]/g, ' ')).replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  const stack: { name: string; at: number }[] = [];
  const AUTO = new Set(['p', 'li', 'td', 'th', 'tr', 'option', 'dt', 'dd', 'thead', 'tbody', 'tfoot', 'colgroup']);
  for (const m of body.matchAll(/<\s*(\/)?\s*([a-zA-Z][\w:-]*)[^>]*?(\/)?>/g)) {
    const name = m[2].toLowerCase();
    if (VOID.has(name) || m[3]) continue;
    if (!m[1]) { stack.push({ name, at: m.index || 0 }); continue; }
    let k = stack.length - 1; while (k >= 0 && stack[k].name !== name) k--;
    if (k < 0) { out.push({ line: lineAt(code, m.index || 0), level: 'warn', ar: `وسم إغلاق </${name}> بلا وسم فتح`, en: `Closing </${name}> without an opening tag` }); continue; }
    for (const x of stack.splice(k).slice(1)) if (!AUTO.has(x.name)) out.push({ line: lineAt(code, x.at), level: 'warn', ar: `الوسم <${x.name}> لم يُغلق`, en: `<${x.name}> is not closed` });
  }
  for (const x of stack) if (!AUTO.has(x.name) && !['html', 'body', 'head'].includes(x.name)) out.push({ line: lineAt(code, x.at), level: 'warn', ar: `الوسم <${x.name}> لم يُغلق`, en: `<${x.name}> is not closed` });
  const ids = new Map<string, number>();
  for (const m of code.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)) { if (ids.has(m[1])) out.push({ line: lineAt(code, m.index || 0), level: 'warn', ar: `المعرّف «${m[1]}» مكرر`, en: `The id "${m[1]}" is repeated` }); else ids.set(m[1], 1); }
  for (const m of code.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/gi)) out.push({ line: lineAt(code, m.index || 0), level: 'warn', ar: 'صورة بلا نص بديل (alt)', en: 'Image without alt text' });
  for (const m of code.matchAll(/href\s*=\s*["']\s*javascript:/gi)) out.push({ line: lineAt(code, m.index || 0), level: 'warn', ar: 'رابط javascript: (استخدم زراً بدلاً منه)', en: 'javascript: link (use a button instead)' });
  if (/<html[\s>]/i.test(code) && !/<title>[^<]+<\/title>/i.test(code)) out.push({ line: 1, level: 'warn', ar: 'الصفحة بلا عنوان <title>', en: 'The page has no <title>' });
  if (/<html[\s>]/i.test(code) && !/name=["']viewport["']/i.test(code)) out.push({ line: 1, level: 'warn', ar: 'لا يوجد وسم viewport للجوال', en: 'No viewport tag for phones' });
  return out.slice(0, 40);
}
