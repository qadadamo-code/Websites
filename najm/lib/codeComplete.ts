// Suggestions for the code editor, with no extra packages: HTML tags and attributes, class names defined in the
// page's own CSS, CSS properties and common values, JavaScript keywords and browser APIs, and any longer word
// already used in the file. Pure functions, so they can be tested without a browser.

export type Lang = 'html' | 'css' | 'js' | 'json' | 'text';
export type Suggestion = { label: string; insert: string; caret?: number; kind: 'tag' | 'attr' | 'class' | 'prop' | 'value' | 'key' | 'word' };
export type Completion = { from: number; to: number; items: Suggestion[] };

const TAGS = 'a abbr address article aside audio b blockquote body br button canvas caption code dd details dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img input label legend li link main mark meta nav noscript ol optgroup option output p picture pre progress script section select small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr ul video'.split(' ');
const ATTRS_ALL = 'class id style title lang dir hidden tabindex role aria-label aria-hidden aria-expanded data- onclick oninput onchange onsubmit'.split(' ');
const ATTRS: Record<string, string[]> = {
  a: ['href', 'target', 'rel', 'download'], img: ['src', 'alt', 'width', 'height', 'loading', 'decoding', 'srcset', 'sizes'],
  input: ['type', 'name', 'value', 'placeholder', 'required', 'min', 'max', 'step', 'pattern', 'autocomplete', 'checked', 'disabled', 'readonly', 'maxlength'],
  button: ['type', 'disabled', 'name', 'value'], form: ['action', 'method', 'novalidate', 'autocomplete'], label: ['for'],
  select: ['name', 'required', 'multiple', 'disabled'], option: ['value', 'selected', 'disabled'], textarea: ['name', 'rows', 'placeholder', 'required', 'maxlength'],
  link: ['rel', 'href', 'as', 'crossorigin'], meta: ['name', 'content', 'charset', 'property'], script: ['src', 'defer', 'async', 'type'],
  video: ['src', 'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'poster'], audio: ['src', 'controls', 'autoplay', 'loop'], source: ['src', 'type', 'srcset', 'media'],
  iframe: ['src', 'title', 'loading', 'allow', 'allowfullscreen'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan', 'scope'], html: ['lang', 'dir'],
};
const BOOL = new Set('required checked disabled readonly multiple selected hidden defer async controls autoplay muted loop playsinline novalidate allowfullscreen download'.split(' '));
const PROPS = 'align-items align-self animation aspect-ratio backdrop-filter background background-color background-image background-position background-size border border-bottom border-color border-left border-radius border-right border-top bottom box-shadow box-sizing color column-gap content cursor direction display filter flex flex-direction flex-grow flex-shrink flex-wrap font font-family font-size font-style font-weight gap grid-area grid-column grid-row grid-template-columns grid-template-rows height inset inset-inline-end inset-inline-start justify-content justify-items left letter-spacing line-height list-style margin margin-block margin-bottom margin-inline margin-left margin-right margin-top max-height max-width min-height min-width object-fit object-position opacity outline overflow overflow-x overflow-y padding padding-block padding-bottom padding-inline padding-left padding-right padding-top place-items pointer-events position right row-gap scroll-behavior text-align text-decoration text-overflow text-shadow text-transform top transform transition user-select vertical-align visibility white-space width word-break z-index'.split(' ');
const VALUES: Record<string, string[]> = {
  display: ['flex', 'grid', 'block', 'inline-block', 'inline-flex', 'none', 'contents'], position: ['relative', 'absolute', 'fixed', 'sticky', 'static'],
  'justify-content': ['center', 'space-between', 'space-around', 'space-evenly', 'flex-start', 'flex-end', 'start', 'end'],
  'align-items': ['center', 'flex-start', 'flex-end', 'stretch', 'baseline', 'start', 'end'], 'flex-direction': ['row', 'column', 'row-reverse', 'column-reverse'],
  'flex-wrap': ['wrap', 'nowrap'], 'text-align': ['center', 'start', 'end', 'right', 'left', 'justify'], 'font-weight': ['400', '500', '600', '700', '800', 'bold', 'normal'],
  overflow: ['hidden', 'auto', 'scroll', 'visible', 'clip'], cursor: ['pointer', 'default', 'not-allowed', 'text', 'grab'], 'object-fit': ['cover', 'contain', 'fill'],
  'white-space': ['nowrap', 'normal', 'pre', 'pre-wrap'], visibility: ['visible', 'hidden'], 'box-sizing': ['border-box', 'content-box'], 'pointer-events': ['none', 'auto'],
  'text-decoration': ['none', 'underline'], 'text-transform': ['uppercase', 'lowercase', 'capitalize', 'none'], direction: ['rtl', 'ltr'], 'scroll-behavior': ['smooth', 'auto'],
};
const JS = 'async await break case catch class const continue default document else export false finally for function if import let new null return switch this throw true try typeof undefined var while window addEventListener querySelector querySelectorAll getElementById classList.toggle classList.add classList.remove setTimeout setInterval clearInterval fetch JSON.parse JSON.stringify localStorage.getItem localStorage.setItem console.log preventDefault textContent innerHTML dataset forEach map filter reduce includes Promise.all'.split(' ');

const take = (list: string[], p: string, n = 12) => { const lp = p.toLowerCase(); return list.filter((x) => x.toLowerCase().startsWith(lp) && x.toLowerCase() !== lp).slice(0, n); };

/** Which language rules apply at this point: inside an HTML page, <style> is CSS and <script> is JavaScript. */
function zone(code: string, pos: number, lang: Lang): Lang {
  if (lang !== 'html') return lang;
  const before = code.slice(Math.max(0, pos - 60000), pos).toLowerCase();
  const so = before.lastIndexOf('<style'), sc = before.lastIndexOf('</style'), jo = before.lastIndexOf('<script'), jc = before.lastIndexOf('</script');
  if (so > sc && before.indexOf('>', so) > -1) return 'css';
  if (jo > jc && before.indexOf('>', jo) > -1) return 'js';
  return 'html';
}

/** Class names defined in the file's CSS (`.name {` or `.name,`), for class="..." in HTML. */
function classes(code: string) {
  const out = new Set<string>(); const re = /\.([a-zA-Z_][\w-]*)(?=[\s,{:.#>+~[])/g; let m: RegExpExecArray | null; let n = 0;
  while ((m = re.exec(code)) && n++ < 4000) out.add(m[1]);
  return [...out];
}
/** Longer words already used in the file, most frequent first. */
function words(code: string, p: string) {
  const seen = new Map<string, number>(); const re = /[A-Za-z_$][\w$-]{3,40}/g; let m: RegExpExecArray | null; let n = 0;
  while ((m = re.exec(code)) && n++ < 30000) seen.set(m[0], (seen.get(m[0]) || 0) + 1);
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter((w) => w !== p);
}

/** Suggestions for the cursor at `pos`, or null when nothing fits. `force` (Ctrl+Space) also suggests with no prefix. */
export function complete(code: string, pos: number, lang: Lang, force = false): Completion | null {
  if (lang === 'text' || lang === 'json' || pos < 0 || pos > code.length || code.length > 400_000) return null;
  const z = zone(code, pos, lang);
  const line = code.slice(code.lastIndexOf('\n', pos - 1) + 1, pos);
  if (z === 'html') {
    const tagStart = line.match(/<([a-zA-Z][\w-]*)?$/);
    if (tagStart) {
      const p = tagStart[1] || '';
      if (!p && !force) return null;
      const items = take(TAGS, p).map((t) => ({ label: t, insert: t, kind: 'tag' as const }));
      return items.length ? { from: pos - p.length, to: pos, items } : null;
    }
    const inTag = code.slice(Math.max(0, pos - 2000), pos).match(/<([a-zA-Z][\w-]*)(\s[^<>]*)$/);
    if (inTag) {
      const cls = inTag[2].match(/\bclass\s*=\s*["']([^"']*)$/);
      if (cls) {
        const p = (cls[1].match(/[\w-]*$/) || [''])[0];
        if (!p && !force) return null;
        const items = take(classes(code), p, 15).map((c) => ({ label: c, insert: c, kind: 'class' as const }));
        return items.length ? { from: pos - p.length, to: pos, items } : null;
      }
      if (/=\s*["'][^"']*$/.test(inTag[2])) return null; // inside some other attribute value
      const p = (inTag[2].match(/[\w-]*$/) || [''])[0];
      if (!p && !force) return null;
      const tag = inTag[1].toLowerCase();
      const have = new Set((inTag[2].match(/\s([\w-]+)(?==|\s|$)/g) || []).map((x) => x.trim()));
      const items = take([...(ATTRS[tag] || []), ...ATTRS_ALL].filter((a) => !have.has(a)), p).map((a) => (BOOL.has(a) || a.endsWith('-')
        ? { label: a, insert: a, kind: 'attr' as const }
        : { label: a, insert: a + '=""', caret: a.length + 2, kind: 'attr' as const }));
      return items.length ? { from: pos - p.length, to: pos, items } : null;
    }
    return null; // plain text in the page: no suggestions
  }
  if (z === 'css') {
    const decl = line.match(/(?:^|[{;\s])([a-z-]+)\s*:\s*([\w-]*)$/);
    if (decl) {
      const p = decl[2];
      if (!p && !force) return null;
      const items = take(VALUES[decl[1]] || [], p).map((v) => ({ label: v, insert: v, kind: 'value' as const }));
      return items.length ? { from: pos - p.length, to: pos, items } : null;
    }
    const prop = line.match(/(?:^|[{;])\s*([a-z-]*)$/);
    if (prop) {
      const p = prop[1];
      if (p.length < 2 && !force) return null;
      const items = take(PROPS, p).map((x) => ({ label: x, insert: x + ': ', kind: 'prop' as const }));
      return items.length ? { from: pos - p.length, to: pos, items } : null;
    }
    return null;
  }
  // JavaScript: keywords, common browser calls and words already in the file
  const m = line.match(/[A-Za-z_$][\w$.]*$/);
  const chain = m ? m[0] : '';
  const parts = chain.split('.'), p = parts.pop() || '', head = parts.pop() || '';
  if (p.length < 2 && !force) return null;
  if (!p && !head) return null;
  // after a dot, the second half of known calls on that name (classList. gives add, remove, toggle) and plain names
  const keys = JS.filter((x) => !x.includes('.')).concat(JS.filter((x) => head && x.startsWith(head + '.')).map((x) => x.slice(head.length + 1)));
  const list = [...take(keys, p, 8).map((x) => ({ label: x, insert: x, kind: 'key' as const })), ...take(words(code, p), p, 8).map((x) => ({ label: x, insert: x, kind: 'word' as const }))];
  const seen = new Set<string>(); const items = list.filter((x) => (seen.has(x.label) ? false : (seen.add(x.label), true))).slice(0, 12);
  return items.length ? { from: pos - p.length, to: pos, items } : null;
}
