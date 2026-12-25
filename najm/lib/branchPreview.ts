// Preview of any branch of the connected repository: its home page with its own local CSS and JS put inside it,
// shown in a locked frame. Nothing is saved, so the project and the live site stay as they are.

/** A branch name GitHub could hold and that is safe to put in a URL. */
export const okBranch = (b: string) => /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,119}$/.test(b) && !b.includes('..') && !b.includes('//') && !/[./]$/.test(b);

const LOCAL = /^(?!\/\/)(?![a-z][a-z0-9+.-]*:)\.?\/?([a-z0-9][a-z0-9_\/-]{0,200}\.(css|js))(?:[?#][^"']*)?$/i;
const CSS_TAG = /<link\b[^>]*\brel\s*=\s*["']?stylesheet["']?[^>]*>/gi;
const JS_TAG = /<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi;
const href = (tag: string) => /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] || '';
const local = (u: string) => LOCAL.exec(u.trim())?.[1] || '';

/** The branch's own stylesheets and scripts that the page links to (at most 8), in page order. */
export function localAssets(html: string): string[] {
  const out: string[] = [];
  const add = (u: string) => { const p = local(u); if (p && !out.includes(p) && out.length < 8) out.push(p); };
  for (const m of html.matchAll(CSS_TAG)) add(href(m[0]));
  for (const m of html.matchAll(JS_TAG)) add(m[2]);
  return out;
}

/** The page with those files placed inline. A file that was not read keeps its tag as it was. */
export function inlineAssets(html: string, files: Record<string, string>): string {
  const has = (p: string) => Object.prototype.hasOwnProperty.call(files, p);
  return html
    .replace(CSS_TAG, (tag) => { const p = local(href(tag)); return p && has(p) ? '<style data-from="' + p + '">' + files[p].replace(/<\/style/gi, '<\\/style') + '</style>' : tag; })
    .replace(JS_TAG, (tag, a: string, src: string, b: string) => {
      const p = local(src); if (!p || !has(p)) return tag;
      const mod = /\btype\s*=\s*["']?module/i.test(a + b) ? ' type="module"' : '';
      return '<script' + mod + ' data-from="' + p + '">' + files[p].replace(/<\/script/gi, '<\\/script') + '</script>';
    });
}
