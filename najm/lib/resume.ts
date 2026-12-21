// A build that the time limit cut off is saved with the sections that were finished (salvage in the generate
// route). This file is the save point: what was asked and what was still owed, so that "continue" carries on from
// where the page stops instead of treating two words as a new request.

export type Cut = { at: string; ask: string; reqs: string[] };

const s = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const MAX_AGE_MS = 14 * 24 * 3600_000;

/** Reads the save point kept in the project's memory; anything malformed or older than two weeks is dropped. */
export function cleanCut(v: unknown, now = Date.now()): Cut | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const at = s(o.at, 40), t = Date.parse(at), ask = s(o.ask, 2000);
  if (!ask || !isFinite(t) || now - t > MAX_AGE_MS || t - now > 3600_000) return undefined;
  const reqs = (Array.isArray(o.reqs) ? o.reqs : []).filter((x): x is string => typeof x === 'string').map((x) => s(x, 220)).filter(Boolean).slice(0, 24);
  return { at, ask, reqs };
}

/** The save point written when a build is cut. A cut during a continuation keeps the first request, not "continue". */
export function makeCut(ask: string, reqs: string[], earlier?: Cut, now = new Date()): Cut | undefined {
  const text = earlier && isResume(ask) ? earlier.ask : s(ask, 2000);
  if (!text) return undefined;
  const list = (reqs.length ? reqs : earlier?.reqs || []).map((x) => s(x, 220)).filter(Boolean).slice(0, 24);
  return { at: now.toISOString(), ask: text, reqs: list };
}

const RESUME_RE = /^(?:(?:يلا|طيب|تمام|ok|okay|please|من فضلك|لو سمحت)[\s،,]*)?(?:(?:كم[ّ]?ل|[أا]كمل|تابع|واصل|استكمل)(?:ي|ه|ها)?(?:\s+(?:لي|لنا))?(?:\s+(?:ال)?(?:باقي|بقية|ناقص|نواقص|بناء|موقع|نظام|صفحة|أقسام|اقسام|تصميم|شغل|عمل)(?:\s+\S+){0,3})?|continue(?:\s+(?:the\s+)?(?:rest|build|site|page|work))?|finish(?:\s+(?:the\s+)?(?:rest|build|site|page))|carry on|go on|keep going|complete the rest)[\s.!،]*$/i;

/** True for a short "carry on" message, in Arabic or English. A message that asks for something specific is not one. */
export function isResume(text: string): boolean {
  const t = s(text, 200);
  return t.length > 0 && t.length <= 80 && RESUME_RE.test(t);
}

/** What the saved page already holds, read from its headings and section ids, in page order. */
export function builtParts(html: string): string[] {
  const body = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const out: string[] = [];
  const re = /<(section|footer|header|nav|main)\b([^>]*)>|<h([12])\b[^>]*>([\s\S]*?)<\/h\3>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) && out.length < 40) {
    if (m[1]) { const id = /\bid\s*=\s*["']([^"']{1,60})["']/i.exec(m[2] || ''); out.push(id ? `<${m[1].toLowerCase()} id="${id[1]}">` : `<${m[1].toLowerCase()}>`); }
    else { const t = s((m[4] || '').replace(/<[^>]+>/g, ' '), 80); if (t) out.push(`h${m[3]}: ${t}`); }
  }
  return out;
}

/** True when the saved page stops without its closing parts: no footer, or no script after the last section. */
export function looksCut(html: string): boolean {
  const low = html.toLowerCase(), lastSection = Math.max(low.lastIndexOf('</section>'), low.lastIndexOf('</main>'));
  return !/<footer\b/.test(low) || low.lastIndexOf('<script') < lastSection;
}

/** The instruction added to the model's brief when the owner asks to carry on after a cut build. */
export function resumeBlock(cut: Cut, html: string): string {
  const parts = builtParts(html);
  return `\n\nCONTINUE A BUILD THAT WAS CUT OFF. The last build ran out of time, so the saved page above holds only the parts that were finished and it ends early. The owner now asks to carry on. This is not a new request and not a redesign.
The request that build was answering, in the owner's own words:
"""${cut.ask}"""
${cut.reqs.length ? 'Everything that request needs:\n' + cut.reqs.map((r, i) => `${i + 1}. ${r}`).join('\n') + '\n' : ''}Already in the saved page, in order (do not rewrite, restyle or repeat any of it):
${parts.length ? parts.map((p) => '- ' + p).join('\n') : '- (no sections found: read the page above)'}
What to do: compare the request with the saved page and add ONLY what is still missing, after the last existing section and in the same design, colours, fonts and language. ${looksCut(html) ? 'The page stops before its ending: add the footer if it has none, and the closing <script> that the existing sections need (menus, sliders, forms, counters), written once and working with the markup that is already there. ' : ''}Answer with <najm-patch> blocks only. If nothing is missing, say so plainly in <najm-note> and change nothing.`;
}
