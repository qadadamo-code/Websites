// Rebuilds an SVG from an allow list of drawing elements and attributes.
// Everything else is dropped: scripts, styles, foreignObject, <use>, images, links, event handlers,
// external references and any url() that does not point inside the same file.

const ALLOWED_TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'text', 'tspan', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'title', 'desc']);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'canvas', 'noscript', 'template', 'animate', 'animatetransform', 'animatemotion', 'set', 'handler', 'listener', 'a', 'image', 'use', 'pattern', 'symbol', 'marker', 'filter', 'metadata', 'switch', 'cursor', 'font', 'font-face']);
const ALLOWED_ATTRS = new Set([
  'viewbox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'd', 'points', 'transform', 'id',
  'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'stroke-dasharray', 'stroke-miterlimit', 'opacity',
  'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'fx', 'fy', 'clip-path', 'mask', 'clippathunits', 'maskunits',
  'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'direction', 'dx', 'dy', 'preserveaspectratio',
]);
const CASE: Record<string, string> = { viewbox: 'viewBox', lineargradient: 'linearGradient', radialgradient: 'radialGradient', clippath: 'clipPath', gradientunits: 'gradientUnits', gradienttransform: 'gradientTransform', clippathunits: 'clipPathUnits', maskunits: 'maskUnits', preserveaspectratio: 'preserveAspectRatio' };

const escAttr = (v: string) => v.replace(/&(?!(?:amp|lt|gt|quot|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escText = (v: string) => v.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/[<>]/g, '');

function safeValue(name: string, value: string): string | null {
  const v = value.replace(/[\u0000-\u001f]/g, '').trim();
  if (v.length > 6000) return null;
  if (/javascript:|data:|vbscript:|expression\s*\(|@import|<|>/i.test(v)) return null;
  // url() may only point at an element in this same file: url(#id)
  for (const m of v.matchAll(/url\s*\(([^)]*)\)/gi)) if (!/^\s*['"]?#[\w-]+['"]?\s*$/.test(m[1])) return null;
  if (name === 'id' && !/^[\w-]{1,60}$/.test(v)) return null;
  return v;
}

/** Returns a clean standalone SVG, or null when nothing drawable is left. */
export function sanitizeSvg(raw: string, maxBytes = 40_000): string | null {
  let src = String(raw || '');
  const start = src.search(/<svg[\s>]/i); const end = src.toLowerCase().lastIndexOf('</svg>');
  if (start < 0 || end < start) return null;
  src = src.slice(start, end + 6).replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '');
  const out: string[] = [];
  const stack: string[] = [];
  let skip = 0; // depth inside a dropped element (its whole content goes)
  let shapes = 0;
  const re = /<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m[5] !== undefined) { if (!skip && stack.length && /^(text|tspan|title|desc)$/.test(stack[stack.length - 1])) out.push(escText(m[5])); continue; }
    const closing = m[1] === '/'; const tag = m[2].toLowerCase().replace(/^svg:/, ''); const selfClose = m[4] === '/';
    if (skip) {
      if (DROP_WITH_CONTENT.has(tag) || !ALLOWED_TAGS.has(tag)) { if (closing) skip--; else if (!selfClose) skip++; }
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) { if (!closing && !selfClose) skip = 1; continue; }
    if (closing) {
      const i = stack.lastIndexOf(tag);
      if (i < 0) continue;
      while (stack.length > i) { const top = stack.pop() as string; out.push(`</${CASE[top] || top}>`); }
      continue;
    }
    if (tag === 'svg' && stack.length) continue; // no nested svg
    if (!stack.length && tag !== 'svg') continue;
    const attrs: string[] = [];
    for (const a of (m[3] || '').matchAll(/([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const name = a[1].toLowerCase();
      if (name.startsWith('on') || name.includes(':') || !ALLOWED_ATTRS.has(name)) continue;
      const val = safeValue(name, a[2] ?? a[3] ?? a[4] ?? '');
      if (val === null) continue;
      attrs.push(`${CASE[name] || name}="${escAttr(val)}"`);
    }
    if (tag === 'svg') { attrs.unshift('xmlns="http://www.w3.org/2000/svg"'); if (!attrs.some((x) => x.startsWith('viewBox='))) attrs.push('viewBox="0 0 512 512"'); }
    if (/^(path|circle|ellipse|rect|line|polyline|polygon|text)$/.test(tag)) shapes++;
    const name = CASE[tag] || tag;
    if (selfClose) { out.push(`<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}/>`); continue; }
    out.push(`<${name}${attrs.length ? ' ' + attrs.join(' ') : ''}>`);
    stack.push(tag);
  }
  while (stack.length) { const top = stack.pop() as string; out.push(`</${CASE[top] || top}>`); }
  const svg = out.join('');
  if (!shapes || !svg.startsWith('<svg') || svg.length > maxBytes) return null;
  return svg;
}
