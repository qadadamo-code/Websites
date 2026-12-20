import { serverChecks, type CheckItem } from './sitecheck';
import { CRAFT_VERSION } from './craft';
import { routeEngine } from './engine/router';

// One decision, shared by the build chat, WhatsApp edits and builds through Claude (MCP), on what may happen to a
// page the model produced: save it, keep it as a draft, or refuse it. It reads the page code only (no model),
// so the same input always gives the same answer and the rule can be tested.

export type GateChannel = 'web' | 'wa' | 'mcp';
export type GateVerdict = 'save' | 'draft' | 'reject' | 'no_change';
export type GateInput = {
  html: string;
  /** The page before this request; empty for a first build. */
  baseHtml?: string | null;
  published: boolean;
  /** A draft already waits (or this channel always saves a live site's edit as a draft). */
  draftOpen?: boolean;
  patchesTotal?: number;
  patchesMissed?: number;
};
export type GateResult = {
  verdict: GateVerdict;
  /** Critical problems in the new page. */
  critical: CheckItem[];
  /** Critical problems the page did not have before this request. */
  fresh: CheckItem[];
  /** Places marked for the owner to fill (data-najm-needs). */
  needs: number;
  /** Some of the model's changes could not be placed. */
  partial: boolean;
};

const crit = (html: string) => serverChecks(html).filter((i) => i.level === 'critical');

export function qualityGate(g: GateInput): GateResult {
  const base = (g.baseHtml || '').trim();
  const isEdit = base.length > 0;
  const needs = (g.html.match(/\sdata-najm-needs\b/g) || []).length;
  const partial = (g.patchesMissed || 0) > 0;
  if (isEdit && g.html.trim() === base) return { verdict: 'no_change', critical: [], fresh: [], needs, partial };
  const critical = crit(g.html);
  const before = new Set(isEdit ? crit(base).map((i) => i.id) : []);
  const fresh = critical.filter((i) => !before.has(i.id));
  let verdict: GateVerdict = 'save';
  if (g.draftOpen) verdict = 'draft'; // the live page stays as it is; the owner reviews the draft
  else if (fresh.length && g.published) verdict = 'draft'; // visitors never get a page this request broke
  else if (fresh.length && isEdit) verdict = 'reject'; // an edit must not replace a working page with a broken one
  return { verdict, critical, fresh, needs, partial };
}

/** True when the stored page is no longer the one a request started from, so saving the result would write over someone's change. */
export function pageMoved(startHtml: string | null | undefined, storedHtml: string | null | undefined): boolean {
  return (startHtml || '') !== (storedHtml || '');
}

/** The line told to the owner when some changes could not be placed. Empty when all were placed. */
export function partialLine(total: number, missed: number): string {
  if (!missed) return '';
  return `\n\nتنبيه: ${missed} من ${total} تغييرات لم أتمكن من وضعها في الصفحة، فالطلب لم يكتمل كله. راجع النتيجة واطلب ما بقي.`;
}

export type GateInfo = { project: string; kind: string; model?: string; ms?: number };

/** What is kept about one finished run: the decision and what it rests on. No page text, no request text. */
export function gateEvidence(channel: GateChannel, info: GateInfo, g: GateInput, r: GateResult) {
  const route = routeEngine({ kind: info.kind, sells: /najm\.pay\.checkout/.test(g.html) });
  return {
    channel, engine: route.serving, target: route.target, project: info.project, kind: info.kind, edit: !!(g.baseHtml || '').trim(), verdict: r.verdict,
    critical: r.critical.map((i) => i.id), fresh: r.fresh.map((i) => i.id), needs: r.needs,
    patches: g.patchesTotal || 0, missed: g.patchesMissed || 0, craft: CRAFT_VERSION, model: info.model || '', ms: info.ms || 0,
  };
}

/** One log line per finished run. */
export function logGate(channel: GateChannel, info: GateInfo, g: GateInput, r: GateResult): void {
  console.log('najm gate ' + JSON.stringify(gateEvidence(channel, info, g, r)));
}
