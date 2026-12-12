export function extract(text: string) {
  const note = (text.match(/<najm-note>([\s\S]*?)<\/najm-note>/) || [])[1]?.trim() || '';
  const suggest = ((text.match(/<najm-suggest>([\s\S]*?)<\/najm-suggest>/) || [])[1] || '')
    .split('\n').map((x) => x.replace(/^[\s\-*•\d.)]+/, '').trim()).filter(Boolean).slice(0, 4);
  const start = text.search(/<!DOCTYPE html>/i);
  const end = text.toLowerCase().lastIndexOf('</html>');
  const html = start >= 0 && end > start ? text.slice(start, end + 7) : '';
  const plan = parsePlan(text);
  return { note, suggest, html, plan };
}

/** Assistant messages keep their suggestions after a marker so the chat can render them as buttons. */
export function withSuggest(note: string, suggest: string[]) {
  return suggest.length ? `${note}\n\n[[sug]]${JSON.stringify(suggest)}` : note;
}

export type Plan = { intro: string; steps: { id: string; text: string }[] };
/** Reads the <najm-plan> block (works on a partial stream too). */
export function parsePlan(text: string): Plan | null {
  // The stream can carry two plans: the one Najm shows at once from the understanding step, then the builder's own
  // detailed one. The latest plan that already has steps is the one on screen.
  const all = [...text.matchAll(/<najm-plan>([\s\S]*?)(<\/najm-plan>|<!DOCTYPE|$)/gi)];
  if (!all.length) return null;
  let best: Plan | null = null;
  for (const m of all) { const p = readPlan(m[1]); if (!best || p.steps.length) best = p; }
  return best;
}
function readPlan(block: string): Plan {
  const lines = block.split('\n').map((x) => x.trim()).filter(Boolean);
  const intro: string[] = []; const steps: { id: string; text: string }[] = [];
  for (const l of lines) {
    const s = l.match(/^[-*•\d.)\s]*([a-z][a-z0-9_-]{1,30})\s*[:：]\s*(.+)$/i);
    if (s) steps.push({ id: s[1].toLowerCase(), text: s[2].trim() }); else if (!steps.length) intro.push(l.replace(/^[-*•]\s*/, ''));
  }
  return { intro: intro.join(' '), steps: steps.slice(0, 10) };
}

export function withPlan(content: string, plan: Plan | null) {
  return plan && plan.steps.length ? `${content}\n\n[[plan]]${JSON.stringify(plan)}` : content;
}

export type Patch = { find: string; replace: string };
export function parsePatches(text: string): Patch[] {
  const block = text.match(/<najm-patch>([\s\S]*?)(<\/najm-patch>|$)/i)?.[1] || '';
  const out: Patch[] = [];
  const re = /<find>([\s\S]*?)<\/find>\s*<replace>([\s\S]*?)<\/replace>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block))) out.push({ find: m[1].replace(/^\n|\n$/g, ''), replace: m[2].replace(/^\n|\n$/g, '') });
  return out;
}
/** Applies find/replace pairs; exact match first, then whitespace-tolerant. */
export function applyPatches(html: string, patches: Patch[]): { html: string; applied: number } {
  let h = html, applied = 0;
  for (const p of patches) {
    if (!p.find.trim()) continue;
    const i = h.indexOf(p.find);
    if (i >= 0) { h = h.slice(0, i) + p.replace + h.slice(i + p.find.length); applied++; continue; }
    const rx = new RegExp(p.find.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
    const m = rx.exec(h);
    if (m) { h = h.slice(0, m.index) + p.replace + h.slice(m.index + m[0].length); applied++; }
  }
  return { html: h, applied };
}
