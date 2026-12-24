import { streamText } from 'ai';
import { qualityReview, staticFix, scriptErrors, repairScripts, repairPatches } from '@/lib/qa';
import { strangeHosts } from '@/lib/untrusted';
import { healthyFirst, markAlive, markSilent, firstWordLimit } from '@/lib/modelHealth';
import { ownerWords } from '@/lib/localPlan';
import { serverChecks } from '@/lib/sitecheck';
import { qualityGate, pageMoved } from '@/lib/qualityGate';
import { recordGate } from '@/lib/gateLog';
import { after } from 'next/server';
import { createHash } from 'node:crypto';
import { sbServer, sbAnon } from '@/lib/supabase/server';
import { siteLimit } from '@/lib/plans';
import { SYSTEM, briefMessage, memoryBlock, SYSTEM_DB_DOC, SYSTEM_DELIVERY_RULES, playbookFor } from '@/lib/prompt';
import { compareSystemQuality } from '@/lib/systemQuality';
import { systemEditEvidence, systemPlanSteps } from '@/lib/systemEditEvidence';
import { modelChain, gatewayErrorCode, creditsFor, MODELS, usageCost } from '@/lib/models';
import { creditGuard } from '@/lib/credits';
import { charge as chargeStars, chargeKey, refund } from '@/lib/charge';
import { extract, withSuggest, withPlan, parsePatches, applyPatches } from '@/lib/extract';
import { rewriteImages } from '@/lib/images';
import { REBUILD_RE, RESTORE_RE, readable, archiveText } from '@/lib/intent';
import { findImgRefs, genImage, hashKey, pool, signedUrl, IMG_CREDITS } from '@/lib/genimg';
import { cleanAttachments, material, attachmentFooter, findLinks, ownsLinks } from '@/lib/attach';
import { directionById } from '@/lib/directions';
import { keepHistory } from '@/lib/brain';
import { isResume, makeCut, resumeBlock } from '@/lib/resume';
import { flagOn, pausedResponse } from '@/lib/flags';
import { hidePrivatePhone } from '@/lib/privatePhone';
import { readSchema, schemaToSeed } from '@/lib/systemSchema';
import { cleanBrain, understand, ledgerBlock, lessonsBlock, pickModel, canUseModel, reviewerFor, mentionsLogo, quickPlan, titleName, autoNamed, tradeLessons, tradeBlock, type Lesson } from '@/lib/brain';

export const maxDuration = 800;

// What earlier owners taught Najm about wording (approved or seen from two different accounts), cached briefly.
let lessonCache: { at: number; list: Lesson[] } = { at: 0, list: [] };
async function sharedLessons(s: Awaited<ReturnType<typeof sbServer>>): Promise<Lesson[]> {
  if (Date.now() - lessonCache.at < 5 * 60_000) return lessonCache.list;
  try {
    const { data } = await s.rpc('najm_lessons_get', { p_secret: process.env.NAJM_CRON_SECRET || '', p_limit: 400 });
    lessonCache = { at: Date.now(), list: Array.isArray(data) ? (data as Lesson[]) : [] };
  } catch { lessonCache = { at: Date.now(), list: lessonCache.list }; }
  return lessonCache.list;
}

// Added to the brief when Najm's admin builds one of the ready templates.
const TEMPLATE_RULE = `

THIS BUILD IS A READY TEMPLATE that many owners will start from and then make their own with a few clicks. Build it as a COMPLETE, real-looking site for one believable sample business of this trade, never an empty frame:
- Invent a tasteful sample business name that fits the trade and use it as a text wordmark (no drawn logo).
- Every section is full: real, specific, well-written content in Arabic with a complete English version behind the language switch; realistic menu/products/services with prices; no lorem ipsum, no "your text here", no empty cards.
- Photos everywhere they belong (hero, every item card, gallery, about, team): each one a vivid, true-to-life photograph of this trade described precisely, never an illustration, an icon or a grey box. At least 14 photos.
- Every control works fully (cart, filters, tabs, booking form, language and theme switch).
- Mark everything a new owner must make their own with data-najm-needs (business name and logo, WhatsApp or phone, address and map, social links, real prices, opening hours), each with one short Arabic sentence.
- Keep every image as an <img> element (not a CSS background) so the owner can swap it with one click.`;

const STARTER_RULE = `

FREE STARTER PREVIEW (strict, overrides the section list above): build ONLY the general look so the owner sees the direction: (1) sticky header with logo wordmark and nav links, (2) a complete, beautiful hero with headline, subline and the two main buttons, (3) ONE short teaser section of max 3 cards, (4) a slim footer. NO other sections, NO working features (no cart, booking, forms, calculators, search, dashboards, language/theme toggles or JS logic beyond the mobile menu); buttons may link to #. The mobile menu must really work: a real <button> with aria-label and aria-expanded that opens and closes the nav links. Never use alert() and never write that something is "available in the full version" or "coming soon" anywhere in the page. Max 2 images. Keep the whole page under 350 lines.
HOW TO TALK ABOUT IT (strict): this is the owner's FIRST DESIGN. Present it with pride, like a designer showing a first concept to a client. In <najm-plan> and <najm-note> NEVER use the words preview, starter, free, trial, basic, simple, initial, معاينة, مبدئي, تجريبي, مجاني, بسيط, and NEVER mention plans, subscribing, paying, upgrading, limits, or what is missing or not included. <najm-note>: 2-3 warm sentences in the owner's dialect: the design direction you chose (colours, mood, typography) and why it suits THIS business and its customers, then ask what they think of it. No technical words (header, footer, hero, font names in Latin). <najm-suggest>: exactly 4 lines, each naming one section or feature that this specific business would gain next, written as a short noun phrase with its benefit, in the owner's dialect, e.g. "صفحة الأطباء بصورهم وتخصصاتهم" or "حجز المواعيد أونلاين مع تأكيد على واتساب".`;
const STARTER_NOTE = '';

/** A build cut off by the time limit: keep every finished section and close the page cleanly. */
function salvage(text: string): string {
  const start = text.search(/<!DOCTYPE html>/i);
  if (start < 0) return '';
  let h = text.slice(start);
  const low = h.toLowerCase();
  const openScript = low.lastIndexOf('<script'), closeScript = low.lastIndexOf('</script>');
  if (openScript > closeScript) h = h.slice(0, openScript);
  else {
    const cut = Math.max(h.toLowerCase().lastIndexOf('</section>') + 10, h.toLowerCase().lastIndexOf('</footer>') + 9, closeScript >= 0 ? closeScript + 9 : -1);
    if (cut > 20) h = h.slice(0, cut);
  }
  if (!/<body/i.test(h) || h.length < 3000) return '';
  return h + '\n</body>\n</html>';
}


export async function POST(req: Request) {
  const { projectId, message, attachments, issueId, brand, chatId, private: privRaw, draft: wantDraft, model: wantModel, direction, mode: wantMode } = (await req.json()) as { mode?: string; projectId: string; message?: string; attachments?: unknown; issueId?: number; brand?: unknown; chatId?: string; private?: boolean; draft?: boolean; model?: string; direction?: string };
  // a private chat changes the site but its text is never stored
  const priv = privRaw === true;
  const brandKit = (Array.isArray(brand) ? brand : []).slice(0, 2).map((b) => ({ name: String(b?.name || 'logo').slice(0, 80), url: String(b?.url || ''), colors: (Array.isArray(b?.colors) ? b.colors : []).filter((c: unknown) => typeof c === 'string' && /^#[0-9A-F]{6}$/i.test(c)).slice(0, 4) as string[] })).filter((b) => b.colors.length);
  const BRAND = brandKit.length ? `\n\nBRAND KIT FROM THE OWNER'S LOGO (extracted from the image pixels, highest priority for colour): ${brandKit.map((b) => `"${b.name}" (${b.url}) colours by dominance: ${b.colors.join(', ')}`).join(' ; ')}. Build the whole colour system from these: the most saturated one is the primary (buttons, links, highlights), the second is the accent, derive tints and shades for backgrounds, borders and hover states, keep text contrast at WCAG AA (never put light text on light tints). Use the logo image itself in the header and footer, sized so it stays sharp. Pick fonts whose personality matches the logo (geometric logo: geometric sans; calligraphic Arabic logo: a matching Arabic display face for headings).` : '';
  let atts = cleanAttachments(attachments);
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const uid = auth.user.id;

  // The project owner, or a member the owner invited. A member's work is charged to the owner's balance.
  const { data: found } = await s.from('najm_projects').select('*').eq('id', projectId).single();
  // Only members with the editor role may build; orders and viewer members cannot change the site.
  const guest = !!found && found.owner !== uid && (await s.rpc('najm_member_edits', { p_project: projectId })).data === true;
  const project = found && (found.owner === uid || guest) ? found : null;
  // a side chat of this project; anything else falls back to the main chat
  let chat: string | null = null;
  if (project && !priv && typeof chatId === 'string' && /^[0-9a-f-]{36}$/i.test(chatId)) {
    const { data: c } = await s.from('najm_chats').select('id').eq('id', chatId).eq('project_id', project.id).maybeSingle();
    chat = c?.id ?? null;
  }
  const inChat = chat ? { chat_id: chat } : {};
  if (!project) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  // A project started from a design screenshot or PDF keeps that reference for its first build only.
  const importRefs = typeof project.memory?.import_refs === 'string' ? project.memory.import_refs : '';
  if (importRefs && !project.html && !atts.length) {
    try { atts = cleanAttachments(JSON.parse(importRefs)); } catch { /* ignore a broken value */ }
  }
  if (importRefs && !guest) {
    const { import_refs: _drop, ...rest } = project.memory || {}; void _drop;
    project.memory = rest;
    await s.from('najm_projects').update({ memory: rest }).eq('id', project.id);
  }
  const { data: profile } = guest
    ? { data: (await s.rpc('najm_payer', { p_project: project.id })).data as { credits: number; phone?: string | null; plan: string; plan_expires_at: string | null; is_admin: boolean } | null }
    : await s.from('najm_profiles').select('credits,phone,plan,plan_expires_at,is_admin').eq('id', uid).single();

  // the platform owner can pause new builds from the admin console (for example during an AI provider outage)
  if (!profile?.is_admin && await flagOn('builds_paused')) return pausedResponse();
  const isEdit = !!project.html;
  const isSystem = project.kind === 'system';
  // Draft mode: the edit is saved beside the live site and replaces it only when the owner applies it.
  // While a draft waits, every new edit refines that draft. A reported defect is always fixed on the live site.
  let draftRow: { html: string; prompt: string | null } | null = null;
  let draftsReady = false;
  if (isEdit && !issueId) {
    const { data: dr, error: dre } = await s.from('najm_drafts').select('html,prompt').eq('project_id', project.id).maybeSingle();
    draftsReady = !dre; // the drafts table exists (schema v25 applied); otherwise edits go live as before
    draftRow = dr && typeof dr.html === 'string' && dr.html ? dr : null;
  }
  if (isSystem && isEdit && !issueId && project.published && !draftsReady) return Response.json({ error: 'SYSTEM_DRAFT_REQUIRED' }, { status: 503 });
  let toDraft = draftsReady && isEdit && !issueId && (wantDraft === true || !!draftRow || (isSystem && project.published));
  const baseHtml: string = (toDraft && draftRow ? draftRow.html : project.html) || '';
  // A plan covers a set number of built sites. A new build beyond it is refused before anything is charged.
  if (!isEdit && profile) {
    const lim = siteLimit(profile.plan, profile.is_admin);
    if (lim !== null) {
      const { count } = await s.from('najm_projects').select('id', { count: 'exact', head: true }).eq('owner', project.owner).not('html', 'is', null).is('archived_at', null).neq('id', project.id);
      if ((count ?? 0) >= lim) return Response.json({ error: 'SITE_LIMIT', limit: lim, plan: profile.plan }, { status: 402 });
    }
  }
  const paid = !!profile && (profile.is_admin || (profile.plan && profile.plan !== 'free' && (!profile.plan_expires_at || new Date(profile.plan_expires_at) > new Date())));
  // Free accounts get a look-and-feel preview only: one starter build, no edits, no features.
  if (!paid && project.html) return Response.json({ error: 'PLAN_REQUIRED' }, { status: 402 });
  if (!profile) return Response.json({ error: 'NO_CREDITS' }, { status: 402 });
  const starter = !paid && !isEdit;
  // A ready template is a real site that Najm's own admin builds once (slug tpl-<id>); it costs the admin no stars.
  const tplBuild = !!profile.is_admin && project.owner === uid && /^tpl-[a-z0-9-]+$/.test(project.slug || '');

  const userText = (message || '').trim() || project.prompt || (atts.length ? 'استخدم المرفقات' : '');
  if (!userText) return Response.json({ error: 'EMPTY' }, { status: 400 });

  // Understanding step: what the owner wants now, what must keep holding from earlier messages, and which model suits the work.
  const brain = cleanBrain(project.brain);
  let earlier: string[] = [];
  if (isEdit && !brain.reqs?.length) {
    // projects made before Najm kept a requirements list: rebuild it once from the conversation
    try {
      const { data: old } = await s.from('najm_messages').select('content').eq('project_id', project.id).eq('role', 'user').order('created_at', { ascending: false }).limit(12);
      earlier = (old || []).map((m) => String(m.content || '').split('\n\n[[att]]')[0]).filter(Boolean).reverse();
      if (!brain.links?.length) brain.links = [...new Set(earlier.flatMap((t) => findLinks(t)))].slice(0, 3);
    } catch { /* the build goes on without history */ }
  }
  const lessons = await sharedLessons(s);
  const logoTalk = mentionsLogo(userText);
  // «هذا موقعي» after Najm treated a link as a reference: read it again, this time as the owner's own site
  const claims = !!brain.links?.length && !brain.logos?.length && userText.length < 200 && ownsLinks(userText);
  const reread = !!brain.links?.length && (logoTalk || claims || (!brain.logos?.length && !brain.tried));
  // The full understanding can be slow on a long message, so a small separate call writes the plan the owner reads first.
  const [und0, mat, qp] = await Promise.all([
    understand({ text: userText, kind: project.kind, isEdit, prev: brain.reqs || [], earlier, lessons, banned: [project.name || ''], timeoutMs: earlier.length ? 16_000 : 12_000 }),
    material(atts, userText, brain.links || [], reread),
    quickPlan({ text: userText, kind: project.kind, isEdit, timeoutMs: 9000 }),
  ]);
  const und = { ...und0, say: und0.steps.length ? und0.say || qp.say : qp.say, steps: und0.steps.length ? und0.steps : qp.steps, name: und0.name || qp.name };
  // The project is named after the business, not after the wording of the first message.
  if (isEdit && und.scope === 'rebuild' && !REBUILD_RE.test(userText)) und.scope = 'medium';
  const renamed = !priv && autoNamed(project.name, project.prompt) ? (isEdit ? titleName(baseHtml || '') : und.name) : '';
  const extra = mat.parts;
  brain.links = [...new Set([...mat.links, ...(brain.links || [])])].slice(0, 4);
  if (mat.logos.length) brain.logos = mat.logos;
  if (brandKit.length) brain.logos = [...new Set([...brandKit.map((b) => b.url).filter((x) => /^https:\/\//.test(x)), ...(brain.logos || [])])].slice(0, 6);
  if (reread || mat.links.length) brain.tried = true;
  // The owner says the last change did not solve it: when that change was charged within the last 55 minutes and Najm
  // has not compensated this project in the last 24 hours, its stars go back before the new attempt starts.
  let compBack = 0;
  const age = (iso?: string) => (iso ? Date.now() - new Date(iso).getTime() : Infinity);
  if (isEdit && !guest && !priv && und.repeat && brain.pay && brain.pay.cost > 0 && age(brain.pay.at) < 55 * 60_000 && age(brain.comp) > 24 * 3600_000) {
    compBack = await refund(uid, brain.pay.key, 'repeat');
    if (compBack > 0) { brain.comp = new Date().toISOString(); console.log('najm auto compensation', project.id, compBack); }
  }
  // "continue" after a build that the time limit cut: carry on from the save point, never a rebuild
  const resume = isEdit && !!brain.cut && isResume(userText) ? brain.cut : null;
  if (resume && und.scope === 'rebuild') und.scope = 'medium';
  const prevReqs = brain.reqs;
  brain.reqs = und.reqs;
  if (und.trade) brain.trade = und.trade;
  keepHistory(brain, prevReqs, 'najm');
  // the design direction the owner picked before the first build stays with the project
  if (!isEdit && directionById(direction)) brain.dir = String(direction);

  // the owner's own pick wins when their plan and balance allow it; otherwise Najm chooses
  // Customers never pick a model: Najm always chooses. Only Najm's admins may force one.
  const manual = !!profile.is_admin && typeof wantModel === 'string' && wantModel !== 'auto' && canUseModel(wantModel, { paid, plan: profile.plan, isAdmin: profile.is_admin, balance: profile.credits, isEdit }) ? wantModel : null;
  const chosenKey = manual || pickModel({ kind: project.kind, isEdit, paid, plan: profile.plan, isAdmin: profile.is_admin, balance: profile.credits, u: und, hasFiles: atts.some((a) => a.type.startsWith('image/') || a.type === 'application/pdf'), text: userText });
  // A reported problem is fixed for free, once per reported build.
  const freeFix = !!(issueId && isEdit && (await s.rpc('najm_issue_claim', { p_issue: issueId, p_project: project.id })).data === true);
  // Minimum balance to start = half the model's listed price (the real charge is usage based), so a build never runs far past the balance.
  const cost = Math.max(30, Math.round(creditsFor(chosenKey) * 0.5));
  const blocked = freeFix || tplBuild ? null : guest
    ? (profile.credits < cost ? Response.json({ error: 'NO_CREDITS', credits: profile.credits ?? 0 }, { status: 402 }) : null)
    : await creditGuard(s, uid, cost);
  if (blocked) return blocked;
  // One build at a time per project, and at most two at once per paying account: the balance check above covers
  // one build, so parallel requests could otherwise run several premium builds for the price of one.
  // A run can last up to maxDuration, so the lock must outlive it: with a shorter lock a second request started while
  // the first was still writing, and its end looked like a stop to the first (work thrown away, stars charged).
  const fresh = (t: string | null | undefined) => !!t && Date.now() - new Date(t).getTime() < (maxDuration + 40) * 1000;
  if (fresh(project.building_since)) return Response.json({ error: 'BUSY', message: 'Najm is still working on this project. Wait for it to finish, or stop it first.' }, { status: 409 });
  if (!freeFix && !tplBuild) {
    const { data: running } = await s.from('najm_projects').select('id,building_since').eq('owner', project.owner).not('building_since', 'is', null);
    const live = (running || []).filter((r) => r.id !== project.id && fresh(r.building_since)).length;
    if (live >= 2) return Response.json({ error: 'BUSY', message: 'Two builds are already running on this account. Wait for one to finish.' }, { status: 429 });
    if (live >= 1 && profile.credits < cost * 2) return Response.json({ error: 'NO_CREDITS', credits: profile.credits ?? 0 }, { status: 402 });
  }

  const chosen = chosenKey;
  await s.from('najm_projects').update({ building_since: new Date().toISOString(), model: chosen, brain, ...(renamed ? { name: renamed } : {}) }).eq('id', project.id);
  const { data: userMsg } = priv ? { data: null as { id: number } | null } : await s.from('najm_messages').insert({ project_id: project.id, owner: uid, role: 'user', content: userText + attachmentFooter(atts), ...inChat }).select('id').single();
  // What this message taught about wording goes to the shared vocabulary (general expressions only, no customer data).
  // The features asked for here are also remembered for the trade (feature names only), so the next owner in the same field gets them offered.
  const learned = priv || tplBuild ? [] : [...und.lessons, ...tradeLessons(und, brain.trade || '', [project.name || ''])].slice(0, 8);
  if (learned.length) after(async () => { try { await s.rpc('najm_learn', { p_secret: process.env.NAJM_CRON_SECRET || '', p_items: learned }); } catch { /* optional */ } });

  const mem = memoryBlock(project.memory);
  // A built site is made again only when the owner says so in clear words; every other request changes it in place.
  const keepSite = isEdit && !freeFix && !REBUILD_RE.test(userText);
  const KEEP_RULE = keepSite ? '\n\nTHIS IS A CHANGE TO AN EXISTING SITE, NOT A NEW BUILD. The owner did not ask to start over, so the site stays as it is and only what the request names changes. Answer with <najm-patch> blocks only, as many as the request needs, and never output the full HTML document. Do not restyle, reorder, rename or rewrite any section, text, image or feature the request does not mention.' : '';
  const brief0 = isEdit
    ? `${playbookFor(project.kind, und.scope !== 'rebuild')}\n\nCurrent website HTML:\n${baseHtml}\n${mem}${isSystem ? SYSTEM_DB_DOC + SYSTEM_DELIVERY_RULES : ''}\n${freeFix ? 'The owner REPORTED A DEFECT in the current page. Find its root cause and fix it completely without changing anything else. Defect report:' : 'Requested change from the owner:'}\n"""${userText}"""`
    : briefMessage(userText, project.kind, profile.phone, project.memory) + (starter ? STARTER_RULE : '') + (tplBuild ? TEMPLATE_RULE : '');
  // Keys the owner saved and opened to the site: the page may call those services through najm.call (names only).
  let SECRETS = '';
  try {
    const { data: sec } = await s.rpc('najm_secrets_list', { p_project: project.id });
    const open = ((sec || []) as { name: string; base_url: string; methods: string[]; site_calls: boolean }[]).filter((x) => x.site_calls).slice(0, 10);
    if (open.length) SECRETS = `\n\nOWNER'S SAVED API KEYS (the values are secret and never in the page): ${open.map((x) => `${x.name} for ${x.base_url} (${x.methods.join('/')})`).join('; ')}. When the owner's request needs one of these services, call it with window.najm.call(NAME, {path:'/relative/path', method:'GET', query:{...}, body:{...}}), which returns a Promise of the parsed reply and rejects on failure (show a friendly message then). Paths are relative to that address. Never put any key, token or placeholder for one in the page, and never call those addresses directly with fetch.`;
  } catch { /* optional */ }
  // The archive: every saved version stays until the project is finished. When the owner asks for something that was
  // on the site before, Najm gets the fullest earlier version to copy the missing parts back from.
  // The kind of work Najm understood from the message travels beside it, so the owner's own words stay as they wrote them.
  const MODE_RULES: Record<string, string> = {
    fix: 'FIX MODE: find the root cause of the problem the owner describes and fix only that, without changing the design, the copy or anything else. Before you answer, trace in the code why it happens; in <najm-note> name the real cause in one plain sentence. Never say it is fixed unless the code you return really removes that cause.',
    design: 'DESIGN MODE: change the look only (colours, fonts, spacing, layout, motion); do not change copy, links, features or data.',
    optimize: 'OPTIMIZE MODE: improve page speed, search visibility and accessibility (lighter and lazy images, unused code removed, titles and descriptions, alt text, contrast) without changing the look, copy or features.',
    agent: 'AGENT MODE: carry this request out end to end without stopping to ask. Split it into steps, do each one, check that every part really works (links, buttons, forms, calculations), then list in <najm-note> what you did in each step and anything that needs the owner\'s decision.',
  };
  const HONEST = isEdit ? '\n\nHONESTY RULE: the server can verify the saved code and static checks, but neither a browser test nor a working business flow is guaranteed. Only report a browser test if it really ran on this exact version. In <najm-note> say only what you changed and the cause you removed. Never write that everything works, never give a percentage such as 100%, and never promise a result you did not put in the code. If part of the request is not done, say which part.' : '';
  const MODE = isEdit && typeof wantMode === 'string' && MODE_RULES[wantMode] ? '\n\n' + MODE_RULES[wantMode] : '';
  // A script that does not parse leaves every button dead. Najm is told the exact error instead of guessing.
  let BROKEN = '';
  if (isEdit) {
    const bad = scriptErrors(baseHtml);
    if (bad.length) {
      BROKEN = `\n\nTHE CURRENT PAGE IS BROKEN: ${bad.length} of its scripts cannot be parsed by the browser, so nothing in that script runs and buttons, menus and forms do not respond. This is the first thing to repair, whatever else was asked.\n${bad.slice(0, 2).map((b) => `Parser error: ${b.msg} at line ${b.line} of the script. Lines around it:\n${b.excerpt}`).join('\n\n')}\nRepair it with <najm-patch> blocks so that the whole script parses. Your result is parsed on the server before it is saved; a result that still does not parse is thrown away.`;
      console.log('najm base page has broken script', project.id, bad[0].msg, bad[0].line);
    }
  }
  let ARCHIVE = '';
  // What the real-browser test measured on this exact page: the model is told facts instead of guessing which control is dead.
  let TESTED = '';
  if (isEdit && baseHtml) {
    try {
      const h0 = createHash('sha256').update(baseHtml, 'utf8').digest('hex');
      const { data: chk } = await s.from('najm_site_checks').select('report').eq('project_id', project.id).eq('html_hash', h0).order('id', { ascending: false }).limit(1).maybeSingle();
      const its = (((chk?.report as { items?: { id: string; en: string; sample?: string }[] } | null)?.items) || []).filter((i) => ['jserror', 'clickerror', 'deadclick', 'formerror', 'formdead'].includes(i.id)).slice(0, 5);
      if (its.length) TESTED = `\n\nMEASURED IN A REAL BROWSER ON THE CURRENT PAGE (facts, not guesses):\n${its.map((i) => `- ${i.en}${i.sample ? ': ' + String(i.sample).slice(0, 300) : ''}`).join('\n')}\nIf the owner's request is about things not working, these are the causes to remove. A function that is called but never defined must be defined; a control with no handler must get one.`;
    } catch { /* the test record is optional */ }
  }
  const baseRead = readable(baseHtml);
  if (isEdit && RESTORE_RE.test(userText)) {
    try {
      const { data: olds } = await s.from('najm_versions').select('id,created_at,html').eq('project_id', project.id).order('created_at', { ascending: false }).limit(10);
      const best = ((olds || []) as { id: number; created_at: string; html: string }[]).filter((v) => v.html && v.html !== baseHtml).map((v) => ({ v, n: readable(v.html) })).sort((x, y) => y.n - x.n)[0];
      if (best && best.n > baseRead * 1.05) {
        ARCHIVE = `\n\nARCHIVE: THE FULLEST EARLIER VERSION OF THIS SITE (saved ${best.v.created_at.slice(0, 16)}, styles removed). The owner says things that were on the site are missing. Compare this archive with the current HTML, find EVERY item, section, text, price and image that exists here and is missing now, and put each one back in its place in the current design with <najm-patch> blocks, using the exact names, prices and image URLs from the archive. Do not invent replacements and do not remove anything that exists now. In <najm-note> list what you restored by name, and say plainly if something the owner named is not in the archive either.\n"""\n${archiveText(best.v.html)}\n"""`;
        console.log('najm archive given', project.id, best.v.id, best.n, baseRead);
      }
    } catch (e) { console.error('najm archive failed', String((e as Error)?.message || e).slice(0, 160)); }
  }
  const brief = brief0 + BRAND + SECRETS + ledgerBlock(und, brain) + lessonsBlock(lessons, userText) + tradeBlock(lessons, brain.trade || '', isEdit) + ARCHIVE + MODE + BROKEN + TESTED + HONEST + KEEP_RULE + (resume && keepSite ? resumeBlock(resume, baseHtml || '') : '');
  const messages = [{ role: 'user' as const, content: [{ type: 'text' as const, text: brief }, ...extra] }];

  const enc = new TextEncoder();
  let push: (t: string) => void = () => {};
  let close: () => void = () => {};
  // Everything sent to the page is also kept on the server every few seconds, so a page that lost its connection
  // (reload, phone asleep) shows the plan, the code and the progress again. Never for a private chat.
  const liveSecret = !priv ? process.env.NAJM_CRON_SECRET || '' : '';
  let liveBuf = ''; let liveAt = 0; let liveQ: Promise<unknown> = Promise.resolve();
  const liveSave = (txt: string) => { if (!liveSecret) return; liveQ = liveQ.then(async () => { try { await sbAnon().rpc('najm_live_put', { p_secret: liveSecret, p_project: project.id, p_text: txt }); } catch { /* progress view only */ } }); };
  liveSave('');
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      push = (t) => {
        liveBuf += t; if (Date.now() - liveAt > 3000) { liveAt = Date.now(); liveSave(liveBuf); }
        try { c.enqueue(enc.encode(t)); } catch { /* client left */ }
      };
      close = () => { try { c.close(); } catch { /* already closed */ } };
    },
  });

  // The owner sees what Najm understood and the steps it will take the moment the request is accepted, before the
  // builder model writes its first word. The builder's own detailed plan replaces it on screen when it arrives.
  const upfrontSteps = isSystem ? (starter ? ['أراجع نوع النظام المطلوب', 'أبني معاينة للتصميم والاتجاه', 'أوضّح ما يعمل في المعاينة وما لم يُربط بعد'] : systemPlanSteps(isEdit)) : und.steps;
  push(`<najm-plan>${und.say}\n${upfrontSteps.map((x, i) => `step${i + 1}: ${x}`).join('\n')}</najm-plan>\n`);

  // Stop the model a little before the platform limit so we can always save and clean up.
  const deadline = Date.now() + (maxDuration - 40) * 1000;

  // The owner can stop a running request: /api/generate/cancel clears building_since and this watcher sees it.
  let cancelled = false;
  const payKey = chargeKey('gen'); // one charge per request, whether it finishes or is stopped
  let curAc: AbortController | null = null;
  const watch = setInterval(async () => {
    try {
      const { data } = await s.from('najm_projects').select('building_since').eq('id', project.id).single();
      if (data && !data.building_since) { cancelled = true; clearInterval(watch); curAc?.abort(); }
    } catch { /* keep building */ }
  }, 3000);
  // One row per finished request for the admin's build success rate and build time (no request text, no page).
  const buildT0 = Date.now(); let outcome = 'error', outModel: string = chosen, outStars = 0, logP: Promise<unknown> = Promise.resolve();
  const done = () => {
    clearInterval(watch); close(); liveSave('');
    if (process.env.NAJM_CRON_SECRET) logP = Promise.resolve(sbAnon().rpc('najm_build_log', { p_secret: process.env.NAJM_CRON_SECRET, p_project: project.id, p_user: uid || null, p_kind: freeFix ? 'fix' : isEdit ? 'edit' : 'build', p_model: (Object.keys(MODELS) as (keyof typeof MODELS)[]).find((k) => MODELS[k].id === outModel) || String(outModel || ''), p_outcome: outcome, p_ms: Date.now() - buildT0, p_stars: outStars })).catch(() => null);
  };
  /** Stopped by the owner: the site stays as it was, and only the work done so far is charged. */
  async function stopNow(m: string, text: string, usage: { inputTokens?: number; outputTokens?: number } | null, imgCount: number) {
    const modelKey = (Object.keys(MODELS) as (keyof typeof MODELS)[]).find((k) => MODELS[k].id === m) || chosen;
    const inTok = usage?.inputTokens || Math.round((SYSTEM.length + brief.length) / 3.6);
    const outTok = usage?.outputTokens || Math.round(text.length / 3.6);
    const { data: bal } = guest ? { data: (await s.rpc('najm_payer', { p_project: project.id })).data as { credits: number } | null } : await s.from('najm_profiles').select('credits').eq('id', uid).single();
    const charge = freeFix || tplBuild || !text ? 0 : Math.min(usageCost(modelKey, inTok, outTok) + imgCount * IMG_CREDITS, Math.max(0, bal?.credits ?? 0));
    if (freeFix) await s.rpc('najm_issue_finish', { p_issue: issueId, p_ok: false });
    if (!priv) await s.from('najm_messages').insert({ project_id: project.id, owner: uid, role: 'assistant', ...inChat, content: 'أُوقف الطلب بناءً على رغبتك، ولم يتغيّر موقعك.' + (charge ? `\n\nكلفة ما أُنجز قبل الإيقاف: ${charge.toLocaleString('en-US')} نجمة` : '\n\nلم تُخصم أي نجوم.') });
    if (charge) await chargeStars(s, project.id, charge, 'stopped ' + project.id + ' ' + m + (guest ? ' member' : ''), payKey);
    console.log('najm stopped by owner', project.id, m, text.length, charge);
    push('\n<najm-stop/>');
    push(`\n<najm-cost>${charge}</najm-cost>`);
    outcome = 'stopped'; outModel = m; outStars = charge;
    done();
  }

  const job = (async () => {
    let lastErr: unknown = null;
    let wasCut = false; // this run was cut by the time limit and saved with its finished sections
    // a model that went silent a few minutes ago waits behind the others instead of costing the owner its wait again
    const chain = healthyFirst(modelChain(chosen));
    try {
    for (const m of chain) {
      if (cancelled) { await stopNow(m, '', null, 0); return; }
      if (deadline - Date.now() < 60_000) break;
      let text = '';
      let failed = false;
      let usage: { inputTokens?: number; outputTokens?: number } | null = null;
      let timedOut = false; wasCut = false;
      const ac = new AbortController();
      curAc = ac;
      const timer = setTimeout(() => { timedOut = true; ac.abort(); }, Math.max(1000, deadline - Date.now()));
      // A model that has written nothing within its limit (lib/modelHealth firstWordLimit) is dropped and the next one takes the
      // request. The limit is long on purpose: a dropped request is still billed, so dropping a model that is only thinking costs twice.
      let stalled = false;
      const t0 = Date.now(); let lastAct = t0;
      const slow = m === chain[chain.length - 1] ? null : setInterval(() => { if (!text && !cancelled && Date.now() - t0 > firstWordLimit(m, chain)) { stalled = true; ac.abort(); } }, 5_000);
      try {
        const result = streamText({ model: m, system: SYSTEM, messages, maxOutputTokens: starter ? 9000 : 48000, abortSignal: ac.signal });
        for await (const part of result.fullStream) {
          lastAct = Date.now();
          if (part.type === 'text-delta') { if (!text) markAlive(m); text += part.text; push(part.text); }
          else if (part.type === 'error') { lastErr = part.error; failed = true; break; }
          else if (part.type === 'abort') { failed = true; break; }
          else if (part.type === 'finish') { usage = (part as unknown as { totalUsage?: typeof usage }).totalUsage || null; }
        }
      } catch (e) { lastErr = e; failed = true; }
      clearTimeout(timer); if (slow) clearInterval(slow);
      if (cancelled) { await stopNow(m, text, usage, 0); return; }
      if (stalled) { markSilent(m); console.error('najm model silent, moving on', m, Math.round((Date.now() - t0) / 1000)); lastErr = new Error('SILENT'); continue; }
      if (timedOut) console.error('najm build hit time limit', m, text.length);
      if (failed && !timedOut && text.length < 200) { console.error('najm model failed', m, String((lastErr as Error)?.message || lastErr).slice(0, 300)); continue; }
      let { note, suggest, html, plan } = extract(text);
      // Targeted edits come back as find/replace patches instead of the whole page.
      let patched = 0, patchTotal = 0, patchLeft = 0;
      if (!html && isEdit && baseHtml) {
        const patches = parsePatches(text);
        if (patches.length) {
          let r = applyPatches(baseHtml, patches);
          // A change that did not land is not done: the same model places it again on the page as it is now.
          if (r.missed.length) {
            console.error('najm patches missed', project.id, m, r.missed.length, 'of', patches.length);
            push('\n<najm-qa>start</najm-qa>');
            const fix = await repairPatches(r.applied ? r.html : baseHtml, r.missed, m, Math.min(deadline - 60_000, Date.now() + 200_000));
            r = { html: fix.html, applied: r.applied + fix.fixed, missed: fix.left };
            console.log('najm patches placed again', project.id, m, fix.fixed, 'left', fix.left.length);
          }
          if (r.applied && r.html !== baseHtml) { html = r.html; patched = r.applied; patchTotal = patches.length; patchLeft = r.missed.length; }
          // nothing landed at all: this answer changed nothing, so the next model tries instead of reporting it as done
          else { console.error('najm no patch landed', project.id, m, patches.length); lastErr = new Error('NO_CHANGE'); continue; }
        }
      }
      if (html && isEdit && (html.trim() === baseHtml.trim() || (isSystem && !systemEditEvidence(baseHtml, html).changed))) { lastErr = new Error('NO_CHANGE'); continue; }
      if (html && isEdit && !patched) console.log('najm full rewrite on edit', project.id, m, text.length);
      // An edit must never lose the owner's content: a rewrite that comes back much smaller than the site is thrown away.
      if (html && keepSite && !patched && readable(html) < baseRead * 0.8) {
        console.error('najm rewrite lost content, discarded', project.id, m, readable(html), baseRead);
        lastErr = new Error('SHRINK'); continue;
      }
      // A change is real only if the page still runs: scripts are parsed here, repaired when they fail,
      // and a result that still cannot run is thrown away instead of being reported as done.
      if (html && isEdit) {
        const bad = scriptErrors(html);
        if (bad.length) {
          push('\n<najm-qa>start</najm-qa>');
          const r = await repairScripts(html, m, Math.min(deadline - 60_000, Date.now() + 200_000));
          html = r.html;
          if (r.left.length) { console.error('najm result has a script that cannot run, discarded', project.id, m, r.left[0]); lastErr = new Error('BROKEN'); continue; }
          console.log('najm repaired broken script', project.id, m, r.fixed);
        }
      }
      if (!html && (timedOut || failed)) {
        html = salvage(text);
        if (html) {
          wasCut = true;
          note = (isEdit ? 'التعديل كان كبير، فحفظتلك كل الأقسام اللي خلصت.' : 'الموقع كان كبير، فحفظتلك كل الأقسام اللي خلصت.') + ' اكتب «كمّل الباقي» وبكمّل الأقسام الناقصة على نفس التصميم.';
          suggest = ['كمّل الباقي', ...suggest].slice(0, 4);
        }
      }
      if (!html) { lastErr = lastErr || new Error(timedOut ? 'TIMEOUT' : 'NO_HTML'); if (timedOut) break; if (text.length < 200) continue; break; }
      if (isSystem && isEdit && !systemEditEvidence(baseHtml, html).changed) { lastErr = new Error('NO_CHANGE'); continue; }
      html = rewriteImages(html);
      // Real photos made by AI for exactly each item, saved for good in storage (charged per image).
      let imgCount = 0;
      const refs = findImgRefs(html).slice(0, starter ? 2 : 36);
      if (refs.length) {
        push(`\n<najm-imgs>${refs.length}</najm-imgs>`);
        const pairs = await pool(refs, 8, async (r0): Promise<[string, string]> => {
          const r = r0;
          try { return await one(r); } finally { push('\n<najm-i/>'); }
        });
        async function one(r: (typeof refs)[number]): Promise<[string, string]> {
          const left = deadline - Date.now() - 15_000;
          if (cancelled || left < 20_000) return [r.url, signedUrl(r)];
          try {
            const img = await genImage(r.desc, r.w, r.h, r.seed, Math.min(55_000, left));
            const ext = /png/.test(img.type) ? 'png' : /webp/.test(img.type) ? 'webp' : 'jpg';
            const path = `${uid}/${project.id}/img/${hashKey(r.desc + '|' + r.w + 'x' + r.h + '|' + r.seed)}.${ext}`;
            const up = await s.storage.from('najm-uploads').upload(path, img.bytes, { contentType: img.type, upsert: false });
            if (up.error && !/exists|duplicate/i.test(up.error.message)) throw up.error;
            imgCount++;
            return [r.url, s.storage.from('najm-uploads').getPublicUrl(path).data.publicUrl];
          } catch (e) {
            console.error('najm gen image failed', String((e as Error)?.message || e).slice(0, 200));
            return [r.url, signedUrl(r)];
          }
        }
        for (const [a, b] of pairs) html = html.split(a).join(b);
      }
      if (cancelled) { await stopNow(m, text, usage, imgCount); return; }
      // Quality review before the owner sees anything (free for the owner).
      push('\n<najm-qa>start</najm-qa>');
      let qaLine = '';
      try {
        if (isSystem && keepSite) {
          // A targeted system edit must not silently rewrite the rest of the project during the quality pass.
          const review = staticFix(html);
          push(`\n<najm-qa>${review.checks}|0</najm-qa>`);
          const remaining = review.left.length + review.bad.length;
          qaLine = `\nفحصت الكود دون تعديل أجزاء أخرى من النظام.${remaining ? ` بقيت ${remaining} ملاحظات من الفحص تحتاج مراجعة.` : ''}`;
        } else {
        const qa = await qualityReview(html, { request: userText, kind: project.kind, phone: profile.phone, timeoutMs: Math.min(90_000, deadline - Date.now() - 20_000), reviewer: reviewerFor(m), reqs: und.reqs });
        html = qa.html;
        push(`\n<najm-qa>${qa.checks}|${qa.fixed.length}</najm-qa>`);
        qaLine = `\nمراجعة الجودة: ${qa.checks} فحصاً${qa.fixed.length ? `، وأصلحتُ ${qa.fixed.length}: ${qa.fixed.slice(0, 4).join('، ')}` : ''}${qa.left.length || qa.unmet?.length ? '، وما زالت هناك نقاط تحتاج متابعة' : qa.fixed.length ? '' : '، لم ترصد الفحوص ملاحظات'}.`;
        if (qa.left.length) qaLine += `\nبقيت ${qa.left.length} ملاحظات من الفحص لم تُحلّ.`;
        if (qa.unmet?.length) qaLine += `\nنقاط تحتاج متابعة: ${qa.unmet.join('؛ ')}.`;
        if (qa.left.length) console.log('najm qa left', project.id, qa.left.join(' | ').slice(0, 300));
        }
      } catch (e) { console.error('najm qa crashed', String((e as Error)?.message || e).slice(0, 200)); }
      if (cancelled) { await stopNow(m, text, usage, imgCount); return; }
      const systemEvidence = isSystem && isEdit ? systemEditEvidence(baseHtml, html) : null;
      if (isEdit && (html.trim() === baseHtml.trim() || systemEvidence?.changed === false)) { lastErr = new Error('NO_CHANGE'); continue; }
      if (isSystem && !toDraft && serverChecks(html).some(i => i.level === 'critical')) { lastErr = new Error('BROKEN'); continue; }
      // Outside addresses the page did not use before and the owner never named (a sign of instructions hidden in a file,
      // a site or a profile Najm read): the owner is told, and a published site's edit waits as a draft.
      let secLine = '';
      // The number the owner signs in with is private: unless they wrote it in their own words, it is not printed on the page.
      if (!isSystem && profile.phone) {
        const hp = hidePrivatePhone(html, profile.phone, { ownerText: [userText, String(project.prompt || ''), ...(und.reqs || []), ...Object.values((project.memory || {}) as Record<string, unknown>).map((v) => String(v ?? ''))].join('\n'), baseHtml });
        if (hp.removed) { html = hp.html; secLine = '\n\nلم أُظهر رقم حسابك في نجم على الموقع لأنك لم تكتبه في طلبك. اكتب لي الرقم الذي تريد أن يراه عملاؤك فأضعه في مكانه.'; console.log('najm private phone hidden', project.id, hp.removed); }
      }
      const strange = strangeHosts(html, baseHtml, ownerWords(userText));
      if (strange.length) {
        console.log('najm strange hosts', project.id, strange.join(','));
        secLine += `\n\nتنبيه أمان: صار الموقع يحمّل شيفرة من عنوان خارجي لم تذكره في طلبك، أو يرسل إليه بيانات: ${strange.join('، ')}. إن لم تطلب ذلك فاكتب «احذف ${strange[0]} من الموقع» أو استرجع النسخة السابقة.`;
        if (isEdit && project.published && !toDraft && draftsReady && !issueId) toDraft = true; // the draft line below tells the owner
      }
      // Quality gate for a live site: an edit with a critical problem (a script that cannot run, a cut page,
      // a secret or an injection hole) is kept as a draft so visitors never get the broken version.
      let gateLine = '';
      if (isEdit && project.published && !toDraft && draftsReady && !issueId) {
        const crit = serverChecks(html).filter((i) => i.level === 'critical');
        if (crit.length) {
          toDraft = true;
          gateLine = `\n\nموقعك منشور، ووجدتُ في هذا التعديل مشكلة تمنع نشره (${crit.map((i) => i.ar).join('، ')})، فحفظته مسودةً ولم يتغيّر موقعك المنشور. اطلب مني إصلاحها ثم اعتمد المسودة.`;
        }
      }
      { const gi = { html, baseHtml: isEdit ? baseHtml : '', published: !!project.published, draftOpen: toDraft }; await recordGate('web', { project: project.id, kind: project.kind, model: m, ms: Date.now() - buildT0 }, gi, qualityGate(gi)); }
      clearInterval(watch); // from here the result is saved: too late to stop
      let draftLine = '';
      if (toDraft) {
        // The live site stays as it is. The version is recorded when the owner applies the draft.
        const label = priv ? '' : (userText || '').replace(/\s+/g, ' ').trim(); // a private chat stores no text
        const now = new Date().toISOString();
        let de: { message: string } | null = null;
        let kept = false;
        if (draftRow) {
          const up = await s.from('najm_drafts').update({ html, prompt: [draftRow.prompt, label].filter(Boolean).join(' · ').slice(-400), created_by: uid, updated_at: now }).eq('project_id', project.id).select('html').maybeSingle();
          de = up.error || (up.data && up.data.html !== html ? { message: 'Draft verification failed' } : null);
          kept = !!up.data && up.data.html === html;
        }
        if (!de && !kept) {
          const added = await s.from('najm_drafts').insert({ project_id: project.id, html, prompt: label.slice(0, 400), created_by: uid, base_at: project.updated_at || now, created_at: now, updated_at: now }).select('html').maybeSingle();
          de = added.error || (added.data?.html !== html ? { message: 'Draft could not be verified' } : null);
        }
        if (de) {
          // A draft can be mandatory; never bypass it or charge for a failed save.
          console.error('najm draft save', de.message);
          throw new Error('SAVE');
        } else {
          await s.from('najm_projects').update({ building_since: null }).eq('id', project.id);
          push('\n<najm-draft/>');
          draftLine = '\n\nحفظتُ هذا التعديل مسودةً، وموقعك الحالي لم يتغيّر. قارن قبل وبعد في المعاينة، ثم اعتمده أو تجاهله.';
        }
      } else {
      // The page may have been changed by another save while this request was being understood and built (a manual
      // edit, a restored version, another channel). Writing over it would lose that change, so nothing is saved or charged.
      let moved = false;
      if (isEdit) {
        const { data: nowPage } = await s.from('najm_projects').select('html').eq('id', project.id).maybeSingle();
        moved = !!nowPage && pageMoved(project.html, nowPage.html);
        if (moved) console.error('najm page moved during build, result not saved', project.id);
      }
      const { data: savedPage, error: saveErr } = moved ? { data: null, error: null }
        : await s.from('najm_projects').update({ html, updated_at: new Date().toISOString(), building_since: null }).eq('id', project.id).select('html').maybeSingle();
      // A system's declared data rules become the server rules of its tables that have neither rules nor records yet.
      if (isSystem && !guest && !moved && !saveErr && savedPage?.html === html) {
        try {
          const declared = readSchema(html);
          if (declared.length) {
            const names = declared.map((d) => d.name);
            const [{ data: have }, { data: rows }] = await Promise.all([
              s.from('najm_collections').select('name,fields').eq('project_id', project.id).in('name', names),
              s.from('najm_records').select('collection').eq('project_id', project.id).in('collection', names).limit(1000),
            ]);
            const ruled = (have || []).filter((c) => Array.isArray(c.fields) && c.fields.length).map((c) => String(c.name));
            const seed = schemaToSeed(declared, ruled, [...new Set((rows || []).map((r) => String(r.collection)))]);
            if (seed.length) {
              const { error: se } = await s.from('najm_collections').upsert(seed.map((d) => ({ project_id: project.id, name: d.name, fields: d.fields, updated_at: new Date().toISOString() })), { onConflict: 'project_id,name' });
              console.log('najm schema rules', project.id, se ? 'failed ' + se.message.slice(0, 120) : seed.map((d) => d.name).join(','));
            }
          }
        } catch (e) { console.error('najm schema rules crashed', String((e as Error)?.message || e).slice(0, 160)); }
      }
      if (moved || saveErr || savedPage?.html !== html) {
        // the result could not be saved: nothing is charged and the site stays as it was
        console.error('najm save failed', project.id, (saveErr?.message || 'Saved content could not be verified').slice(0, 200));
        await s.from('najm_projects').update({ building_since: null }).eq('id', project.id);
        if (freeFix) await s.rpc('najm_issue_finish', { p_issue: issueId, p_ok: false });
        if (userMsg?.id) await s.from('najm_messages').delete().eq('id', userMsg.id);
        push(moved ? '\n<najm-error>MOVED</najm-error>' : '\n<najm-error>SAVE</najm-error>');
        outcome = moved ? 'MOVED' : 'SAVE'; outModel = m;
        done();
        return;
      }
      // Version history: keep every saved state so the owner can go back in one click.
      try {
        const { count } = await s.from('najm_versions').select('id', { count: 'exact', head: true }).eq('project_id', project.id);
        if (!count && project.html) await s.from('najm_versions').insert({ project_id: project.id, owner: uid, html: project.html, label: 'النسخة السابقة', kind: 'base' });
        await s.from('najm_versions').insert({ project_id: project.id, owner: uid, html, label: (priv ? '' : (userText || '').replace(/\s+/g, ' ').trim().slice(0, 140)) || (isEdit ? 'تعديل' : 'بناء'), kind: freeFix ? 'fix' : isEdit ? 'edit' : 'build' });
        const { data: old } = await s.from('najm_versions').select('id').eq('project_id', project.id).order('created_at', { ascending: false }).range(60, 200);
        if (old?.length) await s.from('najm_versions').delete().in('id', old.map((o) => o.id));
      } catch (e) { console.error('najm version save', String((e as Error)?.message || e).slice(0, 200)); }
      }
      // Free trial: remember the exact page this first build produced, so only it can go live for the trial days.
      if (starter && process.env.NAJM_CRON_SECRET) {
        try {
          const hash = createHash('sha256').update(html, 'utf8').digest('hex');
          await sbAnon().rpc('najm_trial_mark', { p_secret: process.env.NAJM_CRON_SECRET, p_user: project.owner, p_project: project.id, p_hash: hash });
        } catch (e) { console.error('najm trial mark', String((e as Error)?.message || e).slice(0, 200)); }
      }
      const usedKey = (Object.keys(MODELS) as (keyof typeof MODELS)[]).find((k) => MODELS[k].id === m);
      const modelKey = usedKey || chosen;
      // Pay for what the model really read and wrote (tokens), never more than the listed price.
      const u = usage as { inputTokens?: number; outputTokens?: number } | null;
      const inTok = u?.inputTokens || Math.round((SYSTEM.length + brief.length) / 3.6);
      const outTok = u?.outputTokens || Math.round(text.length / 3.6);
      // No cap: the owner pays exactly what was used (limited only by the balance left).
      const { data: bal } = guest ? { data: (await s.rpc('najm_payer', { p_project: project.id })).data as { credits: number } | null } : await s.from('najm_profiles').select('credits').eq('id', uid).single();
      const charge = freeFix || tplBuild ? 0 : Math.min(usageCost(modelKey, inTok, outTok) + imgCount * IMG_CREDITS, Math.max(0, bal?.credits ?? 0));
      if (patched) console.log('najm patch edit', project.id, patched, charge);
      if (freeFix) await s.rpc('najm_issue_finish', { p_issue: issueId, p_ok: true });
      const costLine = freeFix ? '\n\nإصلاح البلاغ مجاني، ولم تُخصم أي نجوم.' : `\n\n${isEdit ? "كلفة هذا التعديل" : "كلفة البناء"}: ${charge.toLocaleString("en-US")} نجمة${imgCount ? ` (منها ${imgCount} صورة مولّدة خصيصاً)` : ''}`;
      // The reply never claims more than what landed on the page.
      const leftLine = patchLeft > 0 ? `\n\nتنبيه صريح: من أصل ${patchTotal} تغييرات مقترحة، بقي ${patchLeft} بلا تحقق، فقد يبقى جزء من طلبك دون تنفيذ. أعد إرسال الجزء الناقص وسأنفذه.` : '';
      const compLine = compBack > 0 ? `\n\nلأنك أبلغت عن مشكلة بعد تعديل مدفوع قريب، أعاد نجم إلى رصيدك ${compBack.toLocaleString('en-US')} نجمة تلقائياً.` : '';
      let systemProof = '';
      if (isSystem) {
        // This is emitted only after the exact candidate was returned from the save, above.
        const comparison = compareSystemQuality(isEdit ? baseHtml : null, html);
        const names = [systemEvidence?.markup ? 'هيكل الواجهة أو النص' : '', systemEvidence?.style ? 'التنسيق' : '', systemEvidence?.logic ? 'كود وظائف النظام' : ''].filter(Boolean);
        const checks = comparison.after.checks;
        const missing = checks.filter(c => !c.ok).map(c => c.ar).slice(0, 4);
        const resolved = checks.filter(c => comparison.resolved.includes(c.id)).map(c => c.ar).slice(0, 3);
        systemProof = (isEdit ? 'تحقّقتُ من حفظ كود مختلف عن النسخة السابقة.' : 'تحقّقتُ من حفظ نسخة النظام.')
          + (names.length ? ' قبل وبعد: رصدتُ تغييراً في ' + names.join('، ') + '.' : '')
          + (resolved.length ? '\nصارت موجودة في الكود: ' + resolved.join('؛ ') + '.' : '')
          + (missing.length ? '\nلم نجد دليلاً كافياً في الكود على: ' + missing.join('؛ ') + '.' : '')
          + '\nهذا فحص للكود، لا يثبت أن كل طلب أو إعداد يشتغل ببيانات حقيقية أو بعد إعادة التحميل.'
          + (toDraft ? ' افتح «اختبر المسودة» لمعرفة نتيجة اختبار الواجهة قبل الاعتماد.' : '')
          + (starter ? '\nهذه نسخة تصميم للمعاينة، ولم تُربط فيها وظائف قاعدة البيانات بعد.' : '');
      }
      const replyText = withSuggest(withPlan((systemProof || (patchLeft > 0 ? 'حفظتُ التغييرات التي وصلت إلى الصفحة، لكنني لم أتحقق من اكتمال طلبك.' : (note || 'تم.'))) + (starter ? STARTER_NOTE : '') + qaLine + secLine + (gateLine || draftLine) + leftLine + costLine + compLine, isSystem ? { intro: `قبل البناء: ${und.say}`, steps: upfrontSteps.map((step, idx) => ({ id: `step${idx + 1}`, text: step })) } : plan), suggest);
      if (!priv) await s.from('najm_messages').insert({ project_id: project.id, owner: uid, role: 'assistant', ...inChat, content: replyText });
      else push(`\n<najm-reply>${encodeURIComponent(replyText)}</najm-reply>`); // shown once on this screen, never stored
      // the whole cost in one charge, once for this request (never split, never twice)
      if (charge) await chargeStars(s, project.id, charge, (isEdit ? 'edit ' : 'build ') + project.id + ' ' + m + (guest ? ' member' : ''), payKey);
      // the save point: kept when this run was cut, cleared once a "continue" or a fresh rebuild finished whole
      const hadCut = !!brain.cut;
      if (wasCut && !priv) brain.cut = makeCut(userText, und.reqs, brain.cut) || brain.cut;
      else if (resume || (hadCut && !keepSite)) delete brain.cut;
      if ((charge && !guest) || hadCut !== !!brain.cut || (wasCut && !priv)) await s.from('najm_projects').update({ brain: charge && !guest ? { ...brain, pay: { key: payKey, at: new Date().toISOString(), cost: charge } } : brain }).eq('id', project.id);
      push(`\n<najm-cost>${charge}</najm-cost>`);
      // A long build may finish after the owner left the page: tell them in Najm (and on their phone, when the app is installed).
      if (Date.now() - (deadline - (maxDuration - 40) * 1000) > 40_000 && process.env.NAJM_CRON_SECRET) {
        try { await sbAnon().rpc('najm_build_done', { p_secret: process.env.NAJM_CRON_SECRET, p_user: uid, p_project: project.id, p_title: isEdit ? 'انتهى نجم من تعديلك' : 'انتهى نجم من بناء مشروعك', p_body: (project.name || '') + (charge ? ` · ${charge} نجمة` : '') }); } catch { /* a missed notice is not worth failing the build */ }
      }
      outcome = 'ok'; outModel = m; outStars = charge;
      done();
      return;
    }
    } catch (e) { lastErr = e; console.error('najm job crashed', String((e as Error)?.message || e).slice(0, 300)); }
    await s.from('najm_projects').update({ building_since: null }).eq('id', project.id);
    if (freeFix) await s.rpc('najm_issue_finish', { p_issue: issueId, p_ok: false });
    const failure = lastErr instanceof Error ? lastErr.message : '';
    const code = ['NO_CHANGE', 'SAVE', 'BROKEN'].includes(failure) ? failure : gatewayErrorCode(lastErr);
    // the owner's message stays in the conversation even when the run fails
    push(`\n<najm-error>${code}</najm-error>`);
    outcome = String(code || 'error');
    // attempts that never reach a save are evidence too: every model gave no real change, or a page that cannot run
    if (code === 'NO_CHANGE' || code === 'BROKEN') {
      await recordGate('web', { project: project.id, kind: project.kind, model: outModel, ms: Date.now() - buildT0 },
        { html: baseHtml || '', baseHtml: isEdit ? baseHtml : '', published: !!project.published },
        { verdict: code === 'NO_CHANGE' ? 'no_change' : 'reject', critical: [], fresh: [], needs: 0, partial: false }).catch(() => {});
    }
    done();
  })();
  after(job.then(() => Promise.all([liveQ, logP]))); // let the last progress write (the clean-up) finish too
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'x-najm-cost': String(cost), 'x-najm-model': chosen } });
}
