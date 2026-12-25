import { SPEC_VERSION, type ProjectSpec, type SpecPage } from './contracts';
import { routeEngine, type Route } from './router';
import { unsupported } from './registry';

// Reads a project that was built before engines existed and describes it in the shared contracts, with safe
// defaults. It only reads the stored page; it changes nothing and calls no model.

export type LegacyProject = { id: string; kind?: string | null; name?: string | null; html?: string | null };

const USES: [string, RegExp][] = [
  ['commerce.pay_online', /najm\.pay\.checkout/],
  ['commerce.cod', /najm\.pay\.checkout|najm\.order/],
  ['commerce.price_server', /najm\.pay\.checkout|najm\.order/],
  ['records.store', /najm\.db\.(list|add|update|remove)/],
  ['records.members', /najm\.db\.(me|members)/],
  ['visitors.accounts', /najm\.account\./],
  ['forms.whatsapp', /<form\b/i],
];

function pagesOf(html: string): SpecPage[] {
  const out: SpecPage[] = [{ id: 'home', path: '/', title: (html.match(/<title>([^<]{0,120})<\/title>/i)?.[1] || '').trim(), sections: [] }];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<(section|main|header|footer)\b[^>]*\sid="([A-Za-z][\w-]{0,40})"/g)) {
    if (!seen.has(m[2])) { seen.add(m[2]); out[0].sections.push(m[2]); }
  }
  return out;
}

export function legacySpec(p: LegacyProject): ProjectSpec {
  const html = p.html || '';
  const kind = p.kind || 'website';
  const languages = [/\slang="en/i.test(html.slice(0, 600)) ? 'en' : 'ar'];
  if (/data-(en|ar)=|data-lang|toggleLang|setLang/i.test(html)) languages.push(languages[0] === 'ar' ? 'en' : 'ar');
  const capabilities = ['pages.single', 'quality.gate', 'versions.restore'];
  for (const [id, re] of USES) if (re.test(html) && !capabilities.includes(id)) capabilities.push(id);
  const collections = [...new Set([...html.matchAll(/najm\.db\.(?:list|add|update|remove)\(\s*['"]([a-z][a-z0-9_]{0,39})['"]/g)].map((m) => m[1]))]
    .map((name) => ({ name, fields: [] }));
  return {
    specVersion: SPEC_VERSION, projectId: p.id, kind, name: p.name || '', languages, pages: html ? pagesOf(html) : [],
    collections, roles: [], capabilities, integrations: [], requirements: [], source: 'legacy-html',
  };
}

/** The engine for an existing project, plus what it uses that the serving engine does not enforce. */
export function legacyRoute(p: LegacyProject): Route & { gaps: string[] } {
  const spec = legacySpec(p);
  const route = routeEngine({ kind: spec.kind, sells: spec.capabilities.some((c) => c.startsWith('commerce.')) });
  return { ...route, gaps: unsupported(route.serving, spec.capabilities) };
}
