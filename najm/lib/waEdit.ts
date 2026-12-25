// A site edit requested on WhatsApp, run the same way as an edit in the site-building chat:
// understanding step and standing requirements, the same model choice and prompt, find/replace patches,
// quality review, the published-site safety gate, drafts, version history and usage-based stars.
// Only the owner of the verified WhatsApp number can edit, and only their own projects (checked in SQL).
import { REBUILD_RE } from '@/lib/intent';
import { generateText } from 'ai';
import { sbAnon } from '@/lib/supabase/server';
import { SYSTEM, memoryBlock, SYSTEM_DB_DOC, playbookFor } from '@/lib/prompt';
import { modelChain, creditsFor, MODELS, usageCost } from '@/lib/models';
import { extract, parsePatches, applyPatches } from '@/lib/extract';
import { rewriteImages } from '@/lib/images';
import { findImgRefs, signedUrl } from '@/lib/genimg';
import { qualityReview } from '@/lib/qa';
import { cleanBrain, understand, ledgerBlock, pickModel, reviewerFor } from '@/lib/brain';
import { strangeHosts } from '@/lib/untrusted';
import { qualityGate, partialLine } from '@/lib/qualityGate';
import { recordGate } from '@/lib/gateLog';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://najm.theplanetco.com';
const SECRET = () => process.env.NAJM_CRON_SECRET || '';

type Begin = {
  ok: boolean; err?: string; credits?: number; msg_id: number; user_id: string; project_id: string; name: string; slug: string | null;
  kind: string; memory: Record<string, string> | null; brain: unknown; published: boolean; html: string; draft: boolean;
  plan: string; is_admin: boolean; phone: string | null;
};

export type WaEditResult = { ok: true; reply: string; draft: boolean; charge: number; url: string | null } | { ok: false; reason: string };

const REASONS: Record<string, string> = {
  NOT_LINKED: 'this WhatsApp number is not linked to a Najm account',
  NOT_FOUND: 'project not found for this account',
  NO_SITE: 'no website built yet in this project, build it first from the Najm site',
  SUSPENDED: 'the account is suspended',
  PLAN_REQUIRED: `edits need a paid Najm plan (${SITE}/billing)`,
  NO_CREDITS: `not enough stars, top up at ${SITE}/billing`,
  BUSY: 'Najm is already working on this site, wait until it finishes',
};

/** Runs the whole edit. Never throws: every failure unlocks the project and returns a reason. */
export async function waEdit(phone: string, projectId: string, change: string, deadlineMs: number): Promise<WaEditResult> {
  const sb = sbAnon();
  const text = change.trim().slice(0, 4000);
  if (!text) return { ok: false, reason: 'empty request' };
  const minCost = Math.max(30, Math.round(creditsFor('fast') * 0.5));
  const { data: b0, error: be } = await sb.rpc('najm_wa_edit_begin', { p_secret: SECRET(), p_phone: phone, p_project: projectId, p_text: text, p_min: minCost });
  if (be) { console.error('wa edit begin', be.message); return { ok: false, reason: 'could not start the edit' }; }
  const b = b0 as Begin;
  if (!b?.ok) return { ok: false, reason: REASONS[b?.err || ''] || 'could not start the edit' };

  const fail = async (reason: string) => {
    await sb.rpc('najm_wa_edit_fail', { p_secret: SECRET(), p_phone: phone, p_project: b.project_id, p_msg: b.msg_id }).then(() => {}, () => {});
    return { ok: false as const, reason };
  };

  try {
    const brain = cleanBrain(b.brain);
    const und = await understand({ text, kind: b.kind, isEdit: true, prev: brain.reqs || [], earlier: [], lessons: [], banned: [b.name || ''], timeoutMs: 8000 });
    brain.reqs = und.reqs;
    const chosen = pickModel({ kind: b.kind, isEdit: true, paid: true, plan: b.plan, isAdmin: b.is_admin, balance: b.credits ?? 0, u: und, hasFiles: false, text });
    const baseHtml = b.html;
    const brief = `${playbookFor(b.kind, !REBUILD_RE.test(text))}\n\nCurrent website HTML:\n${baseHtml}\n${memoryBlock(b.memory)}${b.kind === 'system' ? SYSTEM_DB_DOC : ''}\nRequested change from the owner (sent on WhatsApp):\n"""${text}"""` + ledgerBlock(und, brain);

    for (const m of modelChain(chosen)) {
      const left = deadlineMs - Date.now();
      if (left < 90_000) break;
      let out = '';
      let usage: { inputTokens?: number; outputTokens?: number } | undefined;
      try {
        const r = await generateText({ model: m, system: SYSTEM, messages: [{ role: 'user', content: brief }], maxOutputTokens: 48000, abortSignal: AbortSignal.timeout(left - 60_000) });
        out = r.text; usage = r.totalUsage;
      } catch (e) { console.error('wa edit model failed', m, String((e as Error)?.message || e).slice(0, 200)); continue; }
      let { note, html } = extract(out);
      let patchesTotal = 0, patchesMissed = 0;
      if (!html) {
        const patches = parsePatches(out);
        if (patches.length) { const r = applyPatches(baseHtml, patches); if (r.applied) { html = r.html; patchesTotal = patches.length; patchesMissed = r.missed.length; } }
      }
      if (!html) { if (out.length < 200) continue; break; }
      html = rewriteImages(html);
      // AI photos are made later on first view through the signed image link (no wait on WhatsApp).
      for (const r of findImgRefs(html).slice(0, 36)) html = html.split(r.url).join(signedUrl(r));
      let qaLine = '';
      try {
        const qa = await qualityReview(html, { request: text, kind: b.kind, phone: b.phone, timeoutMs: Math.max(10_000, Math.min(90_000, deadlineMs - Date.now() - 30_000)), reviewer: reviewerFor(m), reqs: und.reqs });
        html = qa.html;
        if (qa.fixed.length) qaLine = `\nراجعتُ الجودة وأصلحتُ ${qa.fixed.length} ملاحظة.`;
      } catch (e) { console.error('wa edit qa', String((e as Error)?.message || e).slice(0, 200)); }
      // Same gate as the chat: a waiting draft keeps collecting edits, and a published site never gets a broken page.
      // The shared gate also refuses an edit that changed nothing, or that broke a working page that is not published yet.
      const gateIn = { html, baseHtml, published: b.published, draftOpen: b.draft, patchesTotal, patchesMissed };
      const gate = qualityGate(gateIn);
      await recordGate('wa', { project: b.project_id, kind: b.kind, model: m }, gateIn, gate);
      if (gate.verdict === 'no_change' || gate.verdict === 'reject') { console.error('wa edit gate', gate.verdict, gate.fresh.map((i) => i.id).join(',')); continue; }
      let toDraft = b.draft;
      let gateLine = '';
      if (!toDraft && b.published) {
        const crit = gate.fresh;
        if (crit.length) { toDraft = true; gateLine = `\n\nلقيت بالتعديل مشكلة بتمنع نشره (${crit.map((i) => i.ar).join('، ')})، فحفظته مسودة وموقعك المنشور ما تغيّر. اطلب مني أصلحها.`; }
      }
      // Same protection as the chat: a new outside address the page now loads code from or sends data to, that the
      // owner's WhatsApp message did not name, keeps a published site's edit as a draft and is told to the owner.
      const strange = strangeHosts(html, baseHtml, text);
      let secLine = '', secDraft = false;
      if (strange.length) {
        console.error('wa edit strange hosts', b.project_id, strange.join(','));
        secDraft = b.published && !toDraft;
        if (secDraft) toDraft = true;
        secLine = `\n\nتنبيه أمان: صار الموقع يحمّل شيفرة من عنوان خارجي ما ذكرته في طلبك، أو يرسل له بيانات: ${strange.join('، ')}.` + (secDraft ? ' لذلك حفظت التعديل مسودة وموقعك المنشور ما تغيّر.' : '') + ` إذا ما طلبت هذا اكتب «احذف ${strange[0]} من الموقع».`;
      }
      const draftLine = toDraft && !gateLine && !secDraft ? `\n\nعندك مسودة مفتوحة، فحطيت التعديل عليها وموقعك المنشور ما تغيّر. اعتمدها من ${SITE}/build/${b.project_id}` : '';
      const key = (Object.keys(MODELS) as (keyof typeof MODELS)[]).find((k) => MODELS[k].id === m) || chosen;
      const inTok = usage?.inputTokens || Math.round((SYSTEM.length + brief.length) / 3.6);
      const outTok = usage?.outputTokens || Math.round(out.length / 3.6);
      const charge = usageCost(key, inTok, outTok);
      const url = b.slug ? `${SITE}/s/${b.slug}` : null;
      const body = (note || 'تم التعديل.') + qaLine + partialLine(patchesTotal, patchesMissed) + (gateLine || draftLine) + secLine;
      const { data: fin, error: fe } = await sb.rpc('najm_wa_edit_finish', {
        p_secret: SECRET(), p_phone: phone, p_project: b.project_id, p_html: html, p_to_draft: toDraft, p_label: text,
        p_reply: body + `\n\nكلفة هذا التعديل: ${charge.toLocaleString('en-US')} نجمة`, p_charge: charge, p_reason: m, p_brain: brain,
      });
      if (fe) { console.error('wa edit finish', fe.message); return await fail('saving failed, nothing changed and nothing charged'); }
      const paid = (fin as { charge?: number } | null)?.charge ?? charge;
      const reply = body + `\n\nكلفة التعديل: ${paid.toLocaleString('en-US')} نجمة` + (url && !toDraft ? `\n${url}` : '');
      return { ok: true, reply, draft: toDraft, charge: paid, url };
    }
    return await fail('the edit could not be finished, nothing changed and nothing charged');
  } catch (e) {
    console.error('wa edit crashed', String((e as Error)?.message || e).slice(0, 300));
    return await fail('the edit could not be finished, nothing changed and nothing charged');
  }
}
