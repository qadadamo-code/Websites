import { streamText } from 'ai';
import { SYSTEM, briefMessage, memoryBlock, SYSTEM_DB_DOC, playbookFor } from '@/lib/prompt';
import { modelChain, MODELS, usageCost, modelKey } from '@/lib/models';
import { extract, parsePatches, applyPatches } from '@/lib/extract';
import { rewriteImages } from '@/lib/images';
import { qualityReview } from '@/lib/qa';
import { guess, pickModel, planCeiling, reviewerFor, cleanBrain } from '@/lib/brain';
import { op } from './db';

// A build or edit asked for through Claude. It runs after the tool call has answered (the work takes minutes),
// with the same prompts, model choice, patch edits and quality review as the builder. The result is saved by
// najm_mcp_op('build_finish'): as a draft when the site is published (or a draft already waits), otherwise as the
// current site with a version entry. The owner pays what the model really used, never more than the balance.

export type BuildStart = {
  id: string; name: string; kind: string; prompt: string | null; memory: Record<string, string>; published: boolean;
  base_html: string | null; to_draft: boolean; building_since: string; phone: string | null; plan: string; paid: boolean;
  is_admin: boolean; stars: number; brain: unknown;
};

type Key = keyof typeof MODELS;

/** The model for this request: the one Claude asked for when the plan allows it, otherwise Najm's own choice. */
export function chooseModel(s: BuildStart, request: string, asked?: string): Key {
  const isEdit = !!s.base_html;
  if (asked && asked !== 'auto' && asked in MODELS) {
    const k = modelKey(asked);
    if (MODELS[k].credits <= planCeiling(s.plan, s.is_admin) && s.stars >= MODELS[k].credits * (isEdit ? 0.6 : 1.5)) return k;
  }
  const u = guess(request, s.kind, isEdit, cleanBrain(s.brain).reqs || []);
  return pickModel({ kind: s.kind, isEdit, paid: s.paid, plan: s.plan, isAdmin: s.is_admin, balance: s.stars, u, hasFiles: false, text: request });
}

export async function runBuild(grant: string, s: BuildStart, request: string, chosen: Key): Promise<void> {
  const started = Date.now();
  const deadline = started + 740_000; // the route allows 800 s; keep time to save
  const isEdit = !!s.base_html;
  const mem = memoryBlock(s.memory);
  const brief = isEdit
    ? `${playbookFor(s.kind)}\n\nCurrent website HTML:\n${s.base_html}\n${mem}${s.kind === 'system' ? SYSTEM_DB_DOC : ''}\nRequested change from the owner:\n"""${request}"""`
    : briefMessage(request || s.prompt || s.name, s.kind, s.phone, s.memory);
  const finish = (args: Record<string, unknown>) => op(grant, 'build_finish', { project: s.id, building_since: s.building_since, ...args });

  let lastErr = '';
  try {
    for (const m of modelChain(chosen)) {
      if (deadline - Date.now() < 60_000) break;
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), Math.max(1000, deadline - Date.now()));
      let text = '';
      let usage: { inputTokens?: number; outputTokens?: number } | null = null;
      let failed = false;
      try {
        const r = streamText({ model: m, system: SYSTEM, messages: [{ role: 'user', content: brief }], maxOutputTokens: 48000, abortSignal: ac.signal });
        for await (const part of r.fullStream) {
          if (part.type === 'text-delta') text += part.text;
          else if (part.type === 'error' || part.type === 'abort') { failed = true; lastErr = String((part as { error?: unknown }).error || part.type).slice(0, 200); break; }
          else if (part.type === 'finish') usage = (part as unknown as { totalUsage?: typeof usage }).totalUsage || null;
        }
      } catch (e) { failed = true; lastErr = String((e as Error)?.message || e).slice(0, 200); }
      clearTimeout(timer);
      if (failed && text.length < 200) continue;
      let { note, html } = extract(text);
      if (!html && isEdit && s.base_html) {
        const patches = parsePatches(text);
        if (patches.length) { const r = applyPatches(s.base_html, patches); if (r.applied) html = r.html; }
      }
      if (!html) { lastErr = 'NO_HTML'; if (text.length < 200) continue; break; }
      html = rewriteImages(html);
      try {
        const qa = await qualityReview(html, { request, kind: s.kind, phone: s.phone, timeoutMs: Math.min(90_000, Math.max(10_000, deadline - Date.now() - 20_000)), reviewer: reviewerFor(m) });
        html = qa.html;
      } catch (e) { console.error('najm mcp qa', String((e as Error)?.message || e).slice(0, 200)); }
      const used = (Object.keys(MODELS) as Key[]).find((k) => MODELS[k].id === m) || chosen;
      const u = usage as { inputTokens?: number; outputTokens?: number } | null;
      const inTok = u?.inputTokens || Math.round((SYSTEM.length + brief.length) / 3.6);
      const outTok = u?.outputTokens || Math.round(text.length / 3.6);
      const r = await finish({ success: true, html, note: note || 'تم.', label: request.replace(/\s+/g, ' ').trim().slice(0, 140), stars: usageCost(used, inTok, outTok), model: m });
      if (!r.ok) console.error('najm mcp build finish', s.id, r.error);
      return;
    }
  } catch (e) { lastErr = String((e as Error)?.message || e).slice(0, 200); }
  console.error('najm mcp build failed', s.id, lastErr);
  await finish({ success: false });
}
