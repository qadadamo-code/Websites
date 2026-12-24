// NAJM Studio: visual editing of the saved page source without AI and without stars.
// The page is parsed into a light element tree (body only). Every element gets an index (nid) in source order;
// the preview shows a copy where each tag carries data-nid, so a click in the preview names one source element.
// Edits are small operations replayed on the source by the same parser, on the client for the live preview and
// on the server when saving, so the saved result is exactly what the owner saw.

export type Node = { nid: number; name: string; start: number; openEnd: number; end: number; parent: number; children: number[] };
export type StyleMap = Record<string, string>;
export type Op =
  | { t: 'style'; nid: number; style: StyleMap }
  | { t: 'delete' | 'duplicate' | 'up' | 'down' | 'hide' | 'show'; nid: number }
  | { t: 'var'; name: string; value: string }
  | { t: 'move'; nid: number; to: number; pos: 'before' | 'after' }
  | { t: 'anim'; nid: number; anim: Anim }
  | { t: 'hover'; nid: number; hover: Hover }
  | { t: 'src'; nid: number; url: string }
  | { t: 'insert'; nid: number; html: string }
  // a style that applies only on tablets and phones (tablet: up to 1024px wide) or only on phones (up to 767px)
  | { t: 'rstyle'; nid: number; bp: 'tablet' | 'mobile'; key: string; style: StyleMap }
  // how an element looks while the pointer is over it, while it has keyboard focus, or while it is pressed
  | { t: 'sstyle'; nid: number; state: State; key: string; style: StyleMap }
  // page-wide base styles (design tokens) for the whole text, headings, buttons or links
  | { t: 'gstyle'; target: GTarget; style: StyleMap };

export const STATES = ['hover', 'focus', 'active'] as const;
export type State = (typeof STATES)[number];
export const GTARGETS = ['body', 'headings', 'buttons', 'links'] as const;
export type GTarget = (typeof GTARGETS)[number];

/** Ready entrance animations for any element (played once when it scrolls into view; off for visitors who ask for less motion). */
export const ANIMS = ['', 'fade-up', 'fade', 'zoom', 'slide-start', 'slide-end'] as const;
export type Anim = (typeof ANIMS)[number];
const ANIM_RUNTIME = `<style id="najm-anim">html.najm-anim-on [data-najm-anim]{opacity:0;transition:opacity .8s ease,transform .8s ease}html.najm-anim-on [data-najm-anim="fade-up"]{transform:translateY(32px)}html.najm-anim-on [data-najm-anim="zoom"]{transform:scale(.92)}html.najm-anim-on [data-najm-anim="slide-start"]{transform:translateX(-48px)}html.najm-anim-on [data-najm-anim="slide-end"]{transform:translateX(48px)}html[dir="rtl"].najm-anim-on [data-najm-anim="slide-start"]{transform:translateX(48px)}html[dir="rtl"].najm-anim-on [data-najm-anim="slide-end"]{transform:translateX(-48px)}html.najm-anim-on [data-najm-anim].najm-in{opacity:1;transform:none}@media (prefers-reduced-motion:reduce){html.najm-anim-on [data-najm-anim]{opacity:1;transform:none;transition:none}}</style>
<script id="najm-anim-js">(function(){if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;document.documentElement.classList.add('najm-anim-on');function go(){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('najm-in');io.unobserve(e.target)}})},{threshold:0.12});document.querySelectorAll('[data-najm-anim]').forEach(function(el){io.observe(el)})}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})()</script>`;
/** Ready hover effects: how an element reacts when the pointer is over it (or it gets keyboard focus). */
export const HOVERS = ['', 'lift', 'grow', 'glow', 'dim', 'underline'] as const;
export type Hover = (typeof HOVERS)[number];
const HOVER_RUNTIME = `<style id="najm-hover">[data-najm-hover]{transition:transform .2s ease,box-shadow .2s ease,opacity .2s ease,filter .2s ease}[data-najm-hover="lift"]:hover,[data-najm-hover="lift"]:focus-visible{transform:translateY(-4px);box-shadow:0 12px 28px rgba(0,0,0,.14)}[data-najm-hover="grow"]:hover,[data-najm-hover="grow"]:focus-visible{transform:scale(1.04)}[data-najm-hover="glow"]:hover,[data-najm-hover="glow"]:focus-visible{box-shadow:0 0 0 4px rgba(252,187,0,.35),0 8px 24px rgba(0,0,0,.12)}[data-najm-hover="dim"]:hover,[data-najm-hover="dim"]:focus-visible{opacity:.8}[data-najm-hover="underline"]:hover,[data-najm-hover="underline"]:focus-visible{text-decoration:underline;text-underline-offset:4px}@media (prefers-reduced-motion:reduce){[data-najm-hover]{transition:none}[data-najm-hover]:hover{transform:none}}</style>`;
function withHoverRuntime(html: string): string {
  if (html.includes('id="najm-hover"')) return html;
  const h = html.search(/<\/head>/i);
  if (h >= 0) return html.slice(0, h) + HOVER_RUNTIME + '\n' + html.slice(h);
  const b = html.search(/<body[^>]*>/i);
  if (b < 0) return html;
  const e = html.indexOf('>', b) + 1;
  return html.slice(0, e) + HOVER_RUNTIME + html.slice(e);
}
function withAnimRuntime(html: string): string {
  if (html.includes('id="najm-anim"')) return html;
  const h = html.search(/<\/head>/i);
  if (h >= 0) return html.slice(0, h) + ANIM_RUNTIME + '\n' + html.slice(h);
  const b = html.search(/<body[^>]*>/i);
  if (b < 0) return html;
  const e = html.indexOf('>', b) + 1;
  return html.slice(0, e) + ANIM_RUNTIME + html.slice(e);
}
function setAttr(tag: string, name: string, value: string | null): string {
  const without = tag.replace(new RegExp(`\\s${name}\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)`, 'i'), '');
  if (value === null) return without;
  return without.replace(/^(<[a-zA-Z][a-zA-Z0-9-]*)/, `$1 ${name}="${value.replace(/"/g, '&quot;')}"`);
}
/** A section to insert: no scripts, no inline handlers, no javascript: links, and ids that cannot clash with the page. */
export function cleanBlock(html: string): string {
  return String(html || '').slice(0, 60000)
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '').replace(/<script[^>]*>/gi, '')
    .replace(/<(iframe|object|embed|base|meta|link)\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction)\s*=\s*("|')\s*(javascript|data|vbscript):[^"']*\2/gi, '$1="#"')
    .replace(/\sid\s*=\s*("([^"]*)"|'([^']*)')/gi, (_m, _a, b, c) => ` id="${(b ?? c) + '-b'}"`)
    .trim();
}
const SAFE_URL = /^https:\/\/[^\s"'<>()\\]{4,990}$/;

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param']);
const P_CLOSERS = new Set(['address', 'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul', 'details', 'figcaption']);
const AUTO_CLOSE: Record<string, { close: string[]; stop: string[] }> = {
  li: { close: ['li'], stop: ['ul', 'ol', 'menu'] },
  dt: { close: ['dt', 'dd'], stop: ['dl'] }, dd: { close: ['dt', 'dd'], stop: ['dl'] },
  option: { close: ['option'], stop: ['select', 'datalist', 'optgroup'] },
  tr: { close: ['tr', 'td', 'th'], stop: ['table', 'thead', 'tbody', 'tfoot'] },
  td: { close: ['td', 'th'], stop: ['tr', 'table'] }, th: { close: ['td', 'th'], stop: ['tr', 'table'] },
};
const RAW = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'template', 'svg']);

/** Elements of the body in source order. Unclosed tags close with their parent, like a browser would. */
export function parseTree(html: string): Node[] {
  const nodes: Node[] = [];
  const bodyAt = html.search(/<body[\s>]/i);
  if (bodyAt < 0) return nodes;
  let i = html.indexOf('>', bodyAt) + 1;
  const n = html.length;
  const stack: number[] = [];
  const close = (k: number, at: number) => { nodes[k].end = at; };
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    i = lt;
    if (html.startsWith('<!--', i)) { const e = html.indexOf('-->', i + 4); i = e < 0 ? n : e + 3; continue; }
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(i, i + 40));
    if (!m) { i++; continue; }
    // end of the opening/closing tag, respecting quoted attribute values
    let j = i + m[0].length; let q = '';
    while (j < n) { const c = html[j]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; j++; }
    const tagEnd = Math.min(n, j + 1);
    const name = m[2].toLowerCase();
    if (m[1]) {
      if (name === 'body' || name === 'html') { while (stack.length) close(stack.pop()!, i); break; }
      let found = -1;
      for (let s = stack.length - 1; s >= 0; s--) if (nodes[stack[s]].name === name) { found = s; break; }
      if (found >= 0) { while (stack.length > found) { const k = stack.pop()!; close(k, stack.length === found ? tagEnd : i); } }
      i = tagEnd; continue;
    }
    // tags the browser closes by itself: a new li closes the open li, a block closes an open p, and so on
    const top = () => (stack.length ? nodes[stack[stack.length - 1]].name : '');
    if (top() === 'p' && P_CLOSERS.has(name)) close(stack.pop()!, i);
    const sameKind = AUTO_CLOSE[name];
    if (sameKind) {
      for (let s = stack.length - 1; s >= 0; s--) {
        const nm = nodes[stack[s]].name;
        if (sameKind.stop.includes(nm)) break;
        if (sameKind.close.includes(nm)) { while (stack.length > s) close(stack.pop()!, i); break; }
      }
    }
    const parent = stack.length ? stack[stack.length - 1] : -1;
    const node: Node = { nid: nodes.length, name, start: i, openEnd: tagEnd, end: tagEnd, parent, children: [] };
    nodes.push(node);
    if (parent >= 0) nodes[parent].children.push(node.nid);
    const selfClose = html[j - 1] === '/';
    if (VOID.has(name) || selfClose) { i = tagEnd; continue; }
    if (RAW.has(name)) {
      const c = html.toLowerCase().indexOf('</' + name, tagEnd);
      const e = c < 0 ? n : html.indexOf('>', c) + 1 || n;
      node.end = e; i = e; continue;
    }
    stack.push(node.nid);
    i = tagEnd;
  }
  while (stack.length) close(stack.pop()!, html.length);
  return nodes;
}

/** A copy of the page whose elements carry data-nid (for the preview only, never saved). */
export function annotate(html: string): string {
  const nodes = parseTree(html);
  let out = ''; let at = 0;
  for (const nd of nodes) {
    const tagClose = html[nd.openEnd - 2] === '/' ? nd.openEnd - 2 : nd.openEnd - 1;
    out += html.slice(at, tagClose) + ` data-nid="${nd.nid}"`;
    at = tagClose;
  }
  return out + html.slice(at);
}

const PROPS = new Set(['color', 'background-color', 'background', 'font-size', 'font-weight', 'font-family', 'padding', 'margin', 'border-radius', 'text-align', 'letter-spacing', 'line-height', 'border', 'box-shadow', 'opacity', 'gap', 'max-width', 'width', 'height', 'display', 'justify-content', 'align-items', 'flex-direction', 'grid-template-columns', 'transition', 'transform', 'border-color', 'outline', 'text-decoration']);
/** Only plain values: no url(), expressions, imports, or anything that leaves the declaration. */
export function cleanStyle(style: StyleMap): StyleMap {
  const out: StyleMap = {};
  for (const [k0, v0] of Object.entries(style || {})) {
    const k = String(k0).toLowerCase().trim(); const v = String(v0 ?? '').trim().slice(0, 120);
    if (!PROPS.has(k)) continue;
    if (/[;{}<>\\]|url\s*\(|expression|javascript:|@import|\/\*/i.test(v)) continue;
    out[k] = v;
  }
  return out;
}

function getAttr(tag: string, name: string): string | null {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? (m[2] ?? m[3] ?? '') : null;
}
function setStyle(tag: string, add: StyleMap): string {
  const cur = getAttr(tag, 'style') || '';
  const map = new Map<string, string>();
  for (const part of cur.split(';')) { const c = part.indexOf(':'); if (c > 0) map.set(part.slice(0, c).trim().toLowerCase(), part.slice(c + 1).trim()); }
  for (const [k, v] of Object.entries(add)) { if (v === '') map.delete(k); else map.set(k, v.replace(/"/g, "'")); }
  const val = [...map.entries()].map(([k, v]) => `${k}:${v}`).join(';');
  const without = tag.replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/i, '');
  if (!val) return without;
  return without.replace(/^(<[a-zA-Z][a-zA-Z0-9-]*)/, `$1 style="${val}"`);
}

const BP_MAX = { tablet: 1024, mobile: 767 } as const;
const RESP_RE = /<style id="najm-resp">([\s\S]*?)<\/style>/i;
/** Adds or updates one element's rules for one screen size in the page's responsive style block (made once, in <head>). */
function upsertResp(html: string, bp: 'tablet' | 'mobile', key: string, st: StyleMap): string {
  const m = RESP_RE.exec(html);
  const rules = new Map<string, Map<string, string>>();
  if (m) for (const line of m[1].split('\n')) {
    const r = /^@media \(max-width:(\d+)px\)\{\[data-nr="([a-z0-9]+)"\]\{([^}]*)\}\}$/.exec(line.trim());
    if (!r) continue;
    const mp = new Map<string, string>();
    for (const d of r[3].split(';')) { const c = d.indexOf(':'); if (c > 0) mp.set(d.slice(0, c).trim(), d.slice(c + 1).replace(/\s*!important\s*$/, '').trim()); }
    rules.set((r[1] === String(BP_MAX.mobile) ? 'mobile' : 'tablet') + '|' + r[2], mp);
  }
  const id = bp + '|' + key, cur = rules.get(id) || new Map<string, string>();
  for (const [k, v] of Object.entries(st)) { if (v === '') cur.delete(k); else cur.set(k, v.replace(/"/g, "'")); }
  rules.set(id, cur);
  // tablet rules first, so a phone rule for the same element wins on phones
  const lines = [...rules.entries()].filter(([, mp]) => mp.size)
    .sort(([a], [b]) => (a.startsWith('tablet') ? 0 : 1) - (b.startsWith('tablet') ? 0 : 1))
    .map(([rid, mp]) => { const [b, k] = rid.split('|') as ['tablet' | 'mobile', string]; return `@media (max-width:${BP_MAX[b]}px){[data-nr="${k}"]{${[...mp].map(([p, v]) => `${p}:${v} !important`).join(';')}}}`; });
  const block = `<style id="najm-resp">\n${lines.join('\n')}\n</style>`;
  if (m) return html.slice(0, m.index) + block + html.slice(m.index + m[0].length);
  const head = html.search(/<\/head>/i);
  return head < 0 ? block + html : html.slice(0, head) + block + '\n' + html.slice(head);
}

function decls(body: string): Map<string, string> {
  const mp = new Map<string, string>();
  for (const d of body.split(';')) { const c = d.indexOf(':'); if (c > 0) mp.set(d.slice(0, c).trim(), d.slice(c + 1).replace(/\s*!important\s*$/, '').trim()); }
  return mp;
}
function merge(cur: Map<string, string>, st: StyleMap) { for (const [k, v] of Object.entries(st)) { if (v === '') cur.delete(k); else cur.set(k, v.replace(/"/g, "'")); } }
function putBlock(html: string, m: RegExpExecArray | null, block: string): string {
  if (m) return html.slice(0, m.index) + block + html.slice(m.index + m[0].length);
  const head = html.search(/<\/head>/i);
  return head < 0 ? block + html : html.slice(0, head) + block + '\n' + html.slice(head);
}

const STATE_SEL: Record<State, string> = { hover: 'hover', focus: 'focus-visible', active: 'active' };
const STATE_RE = /<style id="najm-state">([\s\S]*?)<\/style>/i;
/** Adds or updates one element's look for one interaction state (hover, keyboard focus, pressed). */
function upsertState(html: string, state: State, key: string, st: StyleMap): string {
  const m = STATE_RE.exec(html);
  const rules = new Map<string, Map<string, string>>();
  if (m) for (const line of m[1].split('\n')) {
    const r = /^\[data-nr="([a-z0-9]+)"\]:(hover|focus-visible|active)\{([^}]*)\}$/.exec(line.trim());
    if (!r) continue;
    const stt = (Object.keys(STATE_SEL) as State[]).find((k) => STATE_SEL[k] === r[2])!;
    rules.set(stt + '|' + r[1], decls(r[3]));
  }
  const id = state + '|' + key, cur = rules.get(id) || new Map<string, string>();
  merge(cur, st); rules.set(id, cur);
  // hover, then focus, then pressed: the later state wins while both apply
  const rank = (x: string) => STATES.indexOf(x.split('|')[0] as State);
  const lines = [...rules.entries()].filter(([, mp]) => mp.size).sort(([a], [b]) => rank(a) - rank(b))
    .map(([rid, mp]) => { const [sn, k] = rid.split('|') as [State, string]; return `[data-nr="${k}"]:${STATE_SEL[sn]}{${[...mp].map(([p, v]) => `${p}:${v} !important`).join(';')}}`; });
  return putBlock(html, m, `<style id="najm-state">\n${lines.join('\n')}\n</style>`);
}

const GSEL: Record<GTarget, string> = { body: 'body', headings: 'h1,h2,h3,h4,h5,h6', buttons: 'button,.btn,[type="submit"]', links: 'a' };
const GLOBAL_RE = /<style id="najm-global">([\s\S]*?)<\/style>/i;
/** Page-wide base styles, kept in one block at the end of <head> so they follow the page's own styles. */
function upsertGlobal(html: string, target: GTarget, st: StyleMap): string {
  const m = GLOBAL_RE.exec(html);
  const rules = new Map<GTarget, Map<string, string>>();
  if (m) for (const line of m[1].split('\n')) {
    const r = /^([^{}]+)\{([^}]*)\}$/.exec(line.trim());
    const tg = r && (GTARGETS as readonly string[]).find((g) => GSEL[g as GTarget] === r[1].trim());
    if (r && tg) rules.set(tg as GTarget, decls(r[2]));
  }
  const cur = rules.get(target) || new Map<string, string>();
  merge(cur, st); rules.set(target, cur);
  const lines = GTARGETS.filter((g) => rules.get(g)?.size).map((g) => `${GSEL[g]}{${[...rules.get(g)!].map(([p, v]) => `${p}:${v}`).join(';')}}`);
  return putBlock(html, m, `<style id="najm-global">\n${lines.join('\n')}\n</style>`);
}

/** The page-wide value chosen for one target and property ('' when none), so the menus show what is in effect. */
export function globalValue(html: string, target: GTarget, prop: string): string {
  const m = GLOBAL_RE.exec(html);
  if (!m) return '';
  for (const line of m[1].split('\n')) {
    const r = /^([^{}]+)\{([^}]*)\}$/.exec(line.trim());
    if (r && r[1].trim() === GSEL[target]) return decls(r[2]).get(prop) || '';
  }
  return '';
}

/** Applies one operation to the source. Returns the same string when the target is not found. */
export function applyOp(html: string, op: Op): string {
  if (op.t === 'var') {
    const name = op.name.replace(/[^a-zA-Z0-9_-]/g, '');
    const value = String(op.value || '').trim();
    if (!name || /[;{}<>\\]|url\s*\(/i.test(value) || value.length > 80) return html;
    const re = new RegExp(`(--${name}\\s*:\\s*)([^;}]+)`, 'g');
    let done = false;
    const out = html.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (blk) => blk.replace(re, (m, a) => { done = true; return a + value; }));
    return done ? out : html;
  }
  if (op.t === 'gstyle') {
    const st = cleanStyle(op.style);
    if (!Object.keys(st).length || !(GTARGETS as readonly string[]).includes(op.target)) return html;
    return upsertGlobal(html, op.target, st);
  }
  const nodes = parseTree(html);
  if (op.t === 'insert') {
    const block = cleanBlock(op.html);
    if (!block) return html;
    const anchor = nodes[op.nid];
    if (anchor && op.nid >= 0) return html.slice(0, anchor.end) + '\n' + block + html.slice(anchor.end);
    // no anchor: just before the page footer, or at the end of the page
    const foot = nodes.filter((x) => x.name === 'footer').sort((a, b) => a.start - b.start).find((f) => !nodes.some((o) => o.name === 'footer' && o.start < f.start && o.end >= f.end));
    if (foot) return html.slice(0, foot.start) + block + '\n' + html.slice(foot.start);
    const end = html.search(/<\/body>/i);
    return end < 0 ? html + block : html.slice(0, end) + block + '\n' + html.slice(end);
  }
  const nd = nodes[op.nid];
  if (!nd || nd.name === 'body') return html;
  const tag = html.slice(nd.start, nd.openEnd);
  const whole = html.slice(nd.start, nd.end);
  switch (op.t) {
    case 'style': {
      const st = cleanStyle(op.style);
      if (!Object.keys(st).length) return html;
      return html.slice(0, nd.start) + setStyle(tag, st) + html.slice(nd.openEnd);
    }
    case 'rstyle': {
      const st = cleanStyle(op.style);
      if (!Object.keys(st).length || !/^[a-z0-9]{6,12}$/.test(op.key)) return html;
      const have = getAttr(tag, 'data-nr');
      const key = have && /^[a-z0-9]{6,12}$/.test(have) ? have : op.key;
      const marked = have === key ? html : html.slice(0, nd.start) + setAttr(tag, 'data-nr', key) + html.slice(nd.openEnd);
      return upsertResp(marked, op.bp, key, st);
    }
    case 'sstyle': {
      const st = cleanStyle(op.style);
      if (!Object.keys(st).length || !/^[a-z0-9]{6,12}$/.test(op.key) || !(STATES as readonly string[]).includes(op.state)) return html;
      const have = getAttr(tag, 'data-nr');
      const key = have && /^[a-z0-9]{6,12}$/.test(have) ? have : op.key;
      const marked = have === key ? html : html.slice(0, nd.start) + setAttr(tag, 'data-nr', key) + html.slice(nd.openEnd);
      return upsertState(marked, op.state, key, st);
    }
    case 'hide': return html.slice(0, nd.start) + setStyle(tag, { display: 'none' }) + html.slice(nd.openEnd);
    case 'show': return html.slice(0, nd.start) + setStyle(tag, { display: '' }) + html.slice(nd.openEnd);
    case 'delete': return html.slice(0, nd.start) + html.slice(nd.end);
    case 'duplicate': {
      // ids must stay unique
      const copy = whole.replace(/\sid\s*=\s*("([^"]*)"|'([^']*)')/gi, (_m, _a, b, c) => ` id="${(b ?? c) + '-2'}"`);
      return html.slice(0, nd.end) + '\n' + copy + html.slice(nd.end);
    }
    case 'anim': {
      const out = html.slice(0, nd.start) + setAttr(tag, 'data-najm-anim', op.anim || null) + html.slice(nd.openEnd);
      return op.anim ? withAnimRuntime(out) : out;
    }
    case 'hover': {
      const out = html.slice(0, nd.start) + setAttr(tag, 'data-najm-hover', op.hover || null) + html.slice(nd.openEnd);
      return op.hover ? withHoverRuntime(out) : out;
    }
    case 'src': {
      if (nd.name !== 'img' || !SAFE_URL.test(op.url)) return html;
      return html.slice(0, nd.start) + setAttr(setAttr(tag, 'srcset', null), 'src', op.url) + html.slice(nd.openEnd);
    }
    case 'move': {
      const to = nodes[op.to];
      // never into itself or one of its own parts
      if (!to || to.nid === nd.nid || to.name === 'body' || (to.start >= nd.start && to.end <= nd.end) || (nd.start >= to.start && nd.end <= to.end)) return html;
      const piece = html.slice(nd.start, nd.end);
      const rest = html.slice(0, nd.start) + html.slice(nd.end);
      let at = op.pos === 'after' ? to.end : to.start;
      if (at > nd.start) at -= nd.end - nd.start;
      return rest.slice(0, at) + piece + rest.slice(at);
    }
    case 'up': case 'down': {
      const sibs = nd.parent >= 0 ? nodes[nd.parent].children : nodes.filter((x) => x.parent === -1).map((x) => x.nid);
      const k = sibs.indexOf(nd.nid);
      const other = nodes[sibs[op.t === 'up' ? k - 1 : k + 1]];
      if (!other) return html;
      const [a, b] = op.t === 'up' ? [other, nd] : [nd, other];
      return html.slice(0, a.start) + html.slice(b.start, b.end) + html.slice(a.end, b.start) + html.slice(a.start, a.end) + html.slice(b.end);
    }
  }
  return html;
}

export function applyOps(html: string, ops: Op[]): string {
  let h = html;
  for (const op of ops.slice(0, 300)) h = applyOp(h, op);
  return h;
}

/** Colour variables of the page (:root custom properties with a colour value), for the global styles panel. */
export function colorVars(html: string): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const root = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map((m) => m[1]).join(';');
  for (const m of root.matchAll(/--([a-zA-Z0-9_-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\))/g)) {
    if (!out.some((o) => o.name === m[1])) out.push({ name: m[1], value: m[2] });
  }
  return out.slice(0, 16);
}

/** Top level parts of the page (header, sections, footer) for the sections list. */
export function sectionsOf(html: string): { nid: number; name: string; label: string; hidden: boolean }[] {
  const nodes = parseTree(html);
  let roots = nodes.filter((x) => x.parent === -1);
  // a page wrapped in one <main> or <div>: list its children instead
  if (roots.filter((r) => !['script', 'style', 'noscript', 'template'].includes(r.name)).length === 1) {
    const only = roots.find((r) => !['script', 'style', 'noscript', 'template'].includes(r.name))!;
    if (['main', 'div'].includes(only.name)) roots = only.children.map((c) => nodes[c]);
  }
  return roots.filter((r) => ['section', 'header', 'footer', 'nav', 'main', 'div', 'aside', 'article'].includes(r.name)).map((r) => {
    const tag = html.slice(r.start, r.openEnd);
    const id = getAttr(tag, 'id') || ''; const cls = (getAttr(tag, 'class') || '').split(/\s+/)[0] || '';
    const inner = html.slice(r.openEnd, r.end);
    const head = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(inner)?.[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || '';
    return { nid: r.nid, name: r.name, label: (head || id || cls || r.name).slice(0, 60), hidden: /display\s*:\s*none/i.test(getAttr(tag, 'style') || '') };
  }).slice(0, 40);
}

/** Validates operations coming from a browser before replaying them on the server. */
export function cleanOps(ops: unknown): Op[] {
  if (!Array.isArray(ops)) return [];
  const out: Op[] = [];
  for (const o of ops.slice(0, 300)) {
    const x = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
    const t = String(x.t);
    if (t === 'var') { out.push({ t: 'var', name: String(x.name || '').slice(0, 60), value: String(x.value || '').slice(0, 80) }); continue; }
    if (t === 'gstyle') { const g = String(x.target); if ((GTARGETS as readonly string[]).includes(g)) out.push({ t: 'gstyle', target: g as GTarget, style: cleanStyle((x.style || {}) as StyleMap) }); continue; }
    if (t === 'insert') {
      const anchor = Math.floor(Number(x.nid));
      if (typeof x.html === 'string' && x.html.length <= 60000 && out.filter((o) => o.t === 'insert').length < 6) out.push({ t: 'insert', nid: Number.isFinite(anchor) && anchor >= 0 && anchor <= 100000 ? anchor : -1, html: x.html });
      continue;
    }
    const nid = Math.floor(Number(x.nid));
    if (!Number.isFinite(nid) || nid < 0 || nid > 100000) continue;
    if (t === 'style') out.push({ t: 'style', nid, style: cleanStyle((x.style || {}) as StyleMap) });
    else if (t === 'rstyle') { const bp = x.bp === 'mobile' ? 'mobile' : x.bp === 'tablet' ? 'tablet' : null; const key = String(x.key || ''); if (bp && /^[a-z0-9]{6,12}$/.test(key)) out.push({ t: 'rstyle', nid, bp, key, style: cleanStyle((x.style || {}) as StyleMap) }); }
    else if (t === 'sstyle') { const stt = String(x.state); const key = String(x.key || ''); if ((STATES as readonly string[]).includes(stt) && /^[a-z0-9]{6,12}$/.test(key)) out.push({ t: 'sstyle', nid, state: stt as State, key, style: cleanStyle((x.style || {}) as StyleMap) }); }
    else if (['delete', 'duplicate', 'up', 'down', 'hide', 'show'].includes(t)) out.push({ t: t as 'delete', nid });
    else if (t === 'move') { const to = Math.floor(Number(x.to)); if (Number.isFinite(to) && to >= 0 && to <= 100000) out.push({ t: 'move', nid, to, pos: x.pos === 'after' ? 'after' : 'before' }); }
    else if (t === 'anim') { const a = String(x.anim ?? ''); if ((ANIMS as readonly string[]).includes(a)) out.push({ t: 'anim', nid, anim: a as Anim }); }
    else if (t === 'hover') { const a = String(x.hover ?? ''); if ((HOVERS as readonly string[]).includes(a)) out.push({ t: 'hover', nid, hover: a as Hover }); }
    else if (t === 'src') { const u = String(x.url || ''); if (SAFE_URL.test(u)) out.push({ t: 'src', nid, url: u }); }
  }
  return out;
}

/** Runs inside the preview frame in Studio mode: outlines the element under the pointer and reports clicks. */
export const PREVIEW_PICK = `<script>(function(){var on=false,box=null,hov=null;function ensure(){if(box)return;box=document.createElement('div');box.style.cssText='position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #FCBB00;border-radius:4px;background:rgba(252,187,0,.08);transition:all .08s';document.documentElement.appendChild(box)}
function place(el){if(!el){if(box)box.style.display='none';return}ensure();var r=el.getBoundingClientRect();box.style.display='block';box.style.left=r.left+'px';box.style.top=r.top+'px';box.style.width=r.width+'px';box.style.height=r.height+'px'}
function target(e){var t=e.target;while(t&&t.nodeType===1&&!t.hasAttribute('data-nid'))t=t.parentElement;return t&&t.nodeType===1?t:null}
function info(el){var cs=getComputedStyle(el),chain=[],p=el;while(p&&p.nodeType===1&&p.hasAttribute&&p.hasAttribute('data-nid')){chain.unshift({nid:+p.getAttribute('data-nid'),tag:p.tagName.toLowerCase()});p=p.parentElement}
return{najmPick:1,y:window.scrollY||0,anim:el.getAttribute('data-najm-anim')||'',hover:el.getAttribute('data-najm-hover')||'',src:el.tagName==='IMG'?(el.getAttribute('src')||''):'',nid:+el.getAttribute('data-nid'),tag:el.tagName.toLowerCase(),text:(el.innerText||'').replace(/\\s+/g,' ').trim().slice(0,140),html:el.outerHTML.replace(/\\sdata-nid="\\d+"/g,'').slice(0,1800),chain:chain.slice(-6),style:{color:cs.color,'background-color':cs.backgroundColor,'font-size':cs.fontSize,'font-weight':cs.fontWeight,padding:cs.padding,margin:cs.margin,'border-radius':cs.borderRadius,'text-align':cs.textAlign,'line-height':cs.lineHeight,opacity:cs.opacity,'font-family':cs.fontFamily,'letter-spacing':cs.letterSpacing,'box-shadow':cs.boxShadow,border:cs.borderTopWidth+' '+cs.borderTopStyle+' '+cs.borderTopColor,display:cs.display,'flex-direction':cs.flexDirection,'justify-content':cs.justifyContent,'align-items':cs.alignItems,gap:cs.columnGap,width:cs.width,'max-width':cs.maxWidth,height:cs.height}}}
document.addEventListener('mouseover',function(e){if(!on)return;hov=target(e);place(hov)},true);
document.addEventListener('click',function(e){if(!on)return;var el=target(e);if(!el)return;e.preventDefault();e.stopPropagation();var o=info(el);o.add=!!(e.shiftKey||e.metaKey||e.ctrlKey);parent.postMessage(o,'*')},true);
window.addEventListener('scroll',function(){if(on&&hov)place(hov)},true);
window.addEventListener('message',function(e){var d=e.data||{};if(d.najmPickMode!==undefined){on=!!d.najmPickMode;if(!on)place(null)}if(d.najmSelect!==undefined){var el=document.querySelector('[data-nid="'+d.najmSelect+'"]');if(el){el.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(function(){place(el);parent.postMessage(info(el),'*')},250)}}});
})()</script>`;
