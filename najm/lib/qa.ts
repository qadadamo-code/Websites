import { generateText } from 'ai';
import vm from 'node:vm';
import { FAST_MODEL } from './models';
import { parsePatches, applyPatches, type Patch } from './extract';

// Quality review that runs on every build and edit before the owner sees the result.
// Step 1 fixes mechanical problems in code. Step 2 asks a fast model to read the page
// like a customer would and return exact find/replace fixes. Planet pays for this step.

export type QaResult = { html: string; checks: number; fixed: string[]; left: string[]; unmet?: string[] };

const AR_DIGITS = /[٠-٩۰-۹]/g;
const toLatin = (c: string) => String((c.charCodeAt(0) & 0xf) % 10);

function scripts(html: string) {
  const out: { full: string; code: string }[] = [];
  const re = /<script(?![^>]*\bsrc=)(?![^>]*type=["'](?:application\/ld\+json|application\/json|text\/template|importmap|module)["'])[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push({ full: m[0], code: m[1] });
  return out;
}

function syntaxError(code: string): string | null {
  try { new vm.Script(code); return null; } catch (e) { return String((e as Error).message || e).slice(0, 160); }
}

export function staticFix(input: string) {
  let html = input;
  const fixed: string[] = [];
  const left: string[] = [];
  let checks = 0;

  checks++;
  if (!/<meta[^>]+name=["']viewport/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1>\n<meta name="viewport" content="width=device-width, initial-scale=1">');
    fixed.push('أضفت إعداد العرض على الجوال');
  }
  checks++;
  if (!/<meta[^>]+charset/i.test(html)) { html = html.replace(/<head([^>]*)>/i, '<head$1>\n<meta charset="utf-8">'); fixed.push('أضفت ترميز الأحرف'); }
  checks++;
  if (/<html(?![^>]*\blang=)/i.test(html)) {
    const ar = (html.match(/[؀-ۿ]/g) || []).length > 40;
    html = html.replace(/<html/i, ar ? '<html lang="ar" dir="rtl"' : '<html lang="en"');
    fixed.push('حدّدت لغة الصفحة واتجاهها');
  }
  // Planet rule: digits are always 0-9.
  checks++;
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '');
  if (/[\u0660-\u0669\u06F0-\u06F9]/.test(body)) { html = html.replace(AR_DIGITS, toLatin); fixed.push('وحّدت الأرقام إلى 0-9'); }
  // Old copyright years.
  checks++;
  const yr = String(new Date().getFullYear());
  const before0 = html;
  html = html.replace(/(©|&copy;)(\s*)(20[12]\d)(?!\s*[-–]\s*20)/g, (m, c, sp, y) => (y === yr ? m : c + sp + yr));
  if (html !== before0) fixed.push('حدّثت سنة حقوق النشر');
  // Phone numbers inside Arabic text show reversed unless isolated as LTR.
  checks++;
  let phones = 0;
  html = html.replace(/(<body[\s\S]*$)/i, (bodyPart) => bodyPart.replace(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>)|(\+?\d[\d\s-]{8,}\d)/g, (m, tag, num, off, all) => {
    if (tag) return tag;
    const prev = all.slice(Math.max(0, off - 40), off);
    if (/dir=["']ltr["'][^>]*>\s*$/.test(prev) || /<a[^>]+href=["']tel:[^>]*>\s*$/.test(prev)) return m;
    phones++; return `<span dir="ltr" style="unicode-bidi:isolate">${num}</span>`;
  }));
  if (phones) fixed.push(`ضبطت اتجاه ${phones} رقم هاتف`);
  // Leftover placeholder text.
  checks++;
  if (/lorem ipsum|\bTODO\b|\{\{[^}]+\}\}|\bundefined\b(?![\w-])|\bNaN\b/i.test(body)) left.push('placeholder');
  // Images without a real source.
  checks++;
  const before = html;
  html = html.replace(/<img([^>]*?)\ssrc=["'](?:|#|about:blank|undefined|null)["']([^>]*)>/gi, '');
  if (html !== before) fixed.push('أزلت صوراً بلا مصدر');
  // Images without alt text (accessibility + SEO).
  checks++;
  let alts = 0;
  html = html.replace(/<img(?![^>]*\balt=)([^>]*)>/gi, (_m, a) => { alts++; return `<img alt=""${a}>`; });
  if (alts) fixed.push(`أضفت وصفاً بديلاً لـ ${alts} صورة`);
  // Duplicate ids break anchors and scripts.
  checks++;
  const ids = [...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]);
  const dup = [...new Set(ids.filter((v, i) => ids.indexOf(v) !== i))];
  if (dup.length) left.push('duplicate ids: ' + dup.slice(0, 6).join(', '));
  // Broken in-page links.
  checks++;
  const idSet = new Set(ids);
  const dead = [...new Set([...html.matchAll(/href=["']#([\w-]+)["']/g)].map((m) => m[1]).filter((h) => !idSet.has(h)))];
  if (dead.length) left.push('links to missing sections: ' + dead.slice(0, 6).map((d) => '#' + d).join(', '));
  // JavaScript that would not even parse.
  const bad: { full: string; code: string; err: string }[] = [];
  for (const sc of scripts(html)) { checks++; const err = syntaxError(sc.code); if (err) bad.push({ ...sc, err }); }
  // Unbalanced main containers.
  for (const tag of ['section', 'div', 'main', 'footer', 'header', 'nav']) {
    checks++;
    const open = (html.match(new RegExp(`<${tag}[\\s>]`, 'gi')) || []).length;
    const close = (html.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
    if (open !== close) left.push(`unbalanced <${tag}>: ${open} open, ${close} closed`);
  }
  return { html, checks, fixed, left, bad };
}

function visibleText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<img[^>]*alt=["']([^"']*)["'][^>]*>/gi, ' [image: $1] ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14000);
}

type Fix = { find: string; replace: string; why?: string };

function applyFixes(html: string, fixes: Fix[]) {
  let out = html; let n = 0; const done: string[] = [];
  for (const f of fixes) {
    if (!f || typeof f.find !== 'string' || typeof f.replace !== 'string' || f.find.length < 3 || f.find === f.replace) continue;
    const at = out.indexOf(f.find);
    if (at < 0 || out.indexOf(f.find, at + 1) >= 0) continue; // only exact, unique matches
    out = out.slice(0, at) + f.replace + out.slice(at + f.find.length); n++;
    if (f.why) done.push(f.why);
  }
  return { html: out, n, done };
}

function parseJson(text: string): { fixes?: Fix[] } {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return {};
  try { return JSON.parse(m[0]); } catch { return {}; }
}

export async function qualityReview(input: string, ctx: { request: string; kind: string; phone?: string | null; timeoutMs: number; reviewer?: string; reqs?: string[] }): Promise<QaResult> {
  const st = staticFix(input);
  let html = st.html;
  const fixed = [...st.fixed];
  const left = [...st.left];
  let checks = st.checks;
  const unmet: string[] = [];
  const until = Date.now() + Math.max(5_000, ctx.timeoutMs);

  // Repair each script that fails to parse (rare, but it would kill the page's interactivity).
  for (const b of st.bad.slice(0, 3)) {
    const ms = until - Date.now();
    if (ms < 8_000) { left.push('script syntax: ' + b.err); continue; }
    try {
      const { text } = await generateText({
        model: FAST_MODEL, abortSignal: AbortSignal.timeout(Math.min(40_000, ms)),
        system: 'You fix JavaScript syntax errors. Return ONLY the corrected code, no markdown fences, no comments about it. Keep behaviour identical.',
        prompt: `Syntax error: ${b.err}\n\nCode:\n${b.code.slice(0, 20000)}`,
      });
      const code = text.replace(/^```[a-z]*\n?|```$/g, '').trim();
      if (code && !syntaxError(code)) { html = html.replace(b.full, b.full.replace(b.code, '\n' + code + '\n')); fixed.push('أصلحت خطأً برمجياً في السكربت'); }
      else left.push('script syntax: ' + b.err);
    } catch { left.push('script syntax: ' + b.err); }
  }

  // Read the page like the customer would.
  const ms = until - Date.now();
  if (ms > 10_000) {
    checks += 6;
    try {
      const review = (model: string, wait: number) => generateText({
        model, abortSignal: AbortSignal.timeout(wait),
        system: `You are a strict QA reviewer for a generated ${ctx.kind} web page. Compare the page with the owner's request and find REAL defects only:
1. wrong or inconsistent business name, city, phone, prices or facts vs the request (the request wins);
2. placeholder or dummy text (lorem ipsum, "Your Company", "Product 1", "TODO", "{{...}}", "undefined", fake emails like example.com);
3. an image description that does not match the item or section it sits in;
4. spelling or grammar mistakes, broken sentences, mixed languages inside one sentence;
5. the same paragraph repeated, empty headings or buttons with no text;
6. Arabic-Indic digits (use 0-9);
7. a STANDING REQUIREMENT of the owner (listed in the prompt) that the page plainly breaks. Fix it through "fixes" when a text replacement is enough; otherwise list it in "unmet".

When a name is wrong, REPLACE the wrong text with the right one; never insert the corrected name next to the old one, so the name is never shown twice in the same header, sidebar or brand area. If the brand area already shows the name twice (for example a short name and the full name side by side, or text repeating a logo image), remove the extra one. Never change, remove or add <img> tags, logo markup or image URLs.\nDo not invent facts the owner did not give; for unknown facts prefer neutral wording. Do not restyle or rewrite good copy.
Answer ONLY JSON: {"fixes":[{"find":"exact substring copied from the HTML","replace":"corrected text","why":"short Arabic reason"}]}. "find" must be copied character for character from the HTML and be unique. Max 15 fixes. Add "unmet":["short Arabic sentence"] (max 3) ONLY for a standing requirement you are certain the HTML does not satisfy and that you could not fix by text replacement; otherwise omit it. If nothing is wrong answer {"fixes":[]}.`,
        prompt: `Owner request:\n"""${ctx.request.slice(0, 3000)}"""\n${ctx.phone ? `Owner phone: ${ctx.phone}\n` : ''}${ctx.reqs?.length ? `Standing requirements of the owner:\n${ctx.reqs.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n` : ''}${left.length ? `Code checker notes: ${left.join(' | ')}\n` : ''}\nVisible text of the page:\n${visibleText(html)}\n\nHTML (for exact substrings):\n${html.slice(0, 60000)}`,
      });
      const first = ctx.reviewer && ctx.reviewer !== FAST_MODEL ? ctx.reviewer : FAST_MODEL;
      let text = '';
      try { text = (await review(first, Math.min(first === FAST_MODEL ? 60_000 : 40_000, ms))).text; }
      catch (e) { if (first === FAST_MODEL || until - Date.now() < 15_000) throw e; text = (await review(FAST_MODEL, Math.min(45_000, until - Date.now()))).text; }
      const parsed = parseJson(text) as { fixes?: Fix[]; unmet?: unknown };
      for (const u of (Array.isArray(parsed.unmet) ? parsed.unmet : []).slice(0, 3)) if (typeof u === 'string' && u.trim()) unmet.push(u.trim().slice(0, 160));
      const r = applyFixes(html, parsed.fixes || []);
      if (r.n) { html = r.html; fixed.push(...(r.done.length ? r.done : [`صحّحت ${r.n} ملاحظة في المحتوى`])); }
    } catch (e) { console.error('najm qa review failed', String((e as Error)?.message || e).slice(0, 200)); }
  }

  // Never hand back something worse: the result must still be a full page.
  if (!/<\/html>/i.test(html) && /<\/html>/i.test(input)) return { html: st.html, checks, fixed: st.fixed, left, unmet };
  return { html, checks, fixed, left, unmet };
}


/** Where a script stops parsing: the message and the 1-based line. */
function locate(code: string): { msg: string; line: number } | null {
  try { new vm.Script(code, { filename: 'page.js' }); return null; } catch (e) {
    const st = String((e as Error).stack || '');
    const line = Number(st.match(/page\.js:(\d+)/)?.[1] || 0);
    return { msg: String((e as Error).message || e).slice(0, 160), line };
  }
}

/** Scripts of the page that cannot run at all (one such script leaves every button on the page dead). */
export function scriptErrors(html: string): { full: string; code: string; msg: string; line: number; excerpt: string }[] {
  const out: { full: string; code: string; msg: string; line: number; excerpt: string }[] = [];
  for (const sc of scripts(html)) {
    const at = locate(sc.code);
    if (!at) continue;
    const lines = sc.code.split('\n');
    const a = Math.max(0, at.line - 13), b = Math.min(lines.length, at.line + 12);
    out.push({ ...sc, ...at, excerpt: lines.slice(a, b).map((l, i) => `${a + i + 1}: ${l.slice(0, 300)}`).join('\n') });
  }
  return out;
}

/**
 * Really repair scripts that do not parse: the model gets the lines around the error, its answer replaces them, and the
 * script is parsed again. Nothing is reported as fixed unless the whole script parses afterwards.
 */
export async function repairScripts(input: string, model: string, until: number): Promise<{ html: string; fixed: number; left: string[] }> {
  let html = input; let fixed = 0; const left: string[] = [];
  for (const b of scriptErrors(input).slice(0, 3)) {
    let code = b.code; let ok = false; let span = 40;
    for (let round = 0; round < 5 && !ok; round++) {
      const at = locate(code);
      if (!at) { ok = true; break; }
      const ms = until - Date.now();
      if (ms < 10_000) break;
      const lines = code.split('\n');
      const whole = lines.length < 8 || span >= lines.length;
      if (whole && code.length > 70_000) break;
      const a = whole ? 0 : Math.max(0, at.line - 1 - span), z = whole ? lines.length : Math.min(lines.length, at.line + span);
      try {
        const { text } = await generateText({
          model, abortSignal: AbortSignal.timeout(Math.min(whole ? 120_000 : 60_000, ms)), maxOutputTokens: 30000,
          system: 'You repair JavaScript that fails to parse. You get an excerpt of a file with its line numbers and the parser error. Return ONLY the corrected excerpt as plain code: the same lines, without line numbers, without markdown fences and without any explanation. Keep the behaviour identical and change as little as possible. If the cause is clearly outside the excerpt (for example a bracket or string that was opened earlier and never closed), answer with the single word NEED_MORE.',
          prompt: `Parser error: ${at.msg} (line ${at.line})\nExcerpt, lines ${a + 1} to ${z}:\n${lines.slice(a, z).map((l, i) => `${a + i + 1}: ${l}`).join('\n')}`,
        });
        const ans = text.replace(/^```[a-z]*\n?|```\s*$/g, '').replace(/\s+$/, '');
        if (!ans || /^NEED_MORE\b/.test(ans.trim())) { span *= 4; continue; }
        // some models echo the line numbers: drop them only when every line carries its own number in order
        let got = ans.split('\n');
        if (got.length > 1 && got.every((l, k) => l.startsWith(`${a + k + 1}: `) || l === `${a + k + 1}:`)) got = got.map((l, k) => l.slice(String(a + k + 1).length + 1).replace(/^ /, ''));
        const next = [...lines.slice(0, a), ...got, ...lines.slice(z)].join('\n');
        const after = locate(next);
        // keep the attempt only when it parses or moves the error further down the file
        if (!after) { code = next; ok = true; } else if (after.line > at.line) { code = next; } else { span *= 4; }
      } catch { span *= 2; }
    }
    if (ok || !locate(code)) { html = html.replace(b.full, () => b.full.replace(b.code, () => code)); fixed++; }
    else left.push(`${b.msg} (line ${b.line})`);
  }
  return { html, fixed, left };
}


/**
 * Changes the model wrote but that did not land: the text it asked to replace is not in the page (it quoted
 * the code from memory). The same model gets the page as it is now with those changes and returns them again
 * with the text copied from the page. Whatever still does not land is returned, so the reply can say so.
 */
export async function repairPatches(input: string, missed: Patch[], model: string, until: number): Promise<{ html: string; fixed: number; left: Patch[] }> {
  let html = input; let left = missed.slice(0, 12); let fixed = 0;
  for (let round = 0; round < 2 && left.length; round++) {
    const ms = until - Date.now();
    if (ms < 15_000 || html.length > 400_000) break;
    try {
      const { text } = await generateText({
        model, abortSignal: AbortSignal.timeout(Math.min(150_000, ms)), maxOutputTokens: 30000,
        system: 'You apply code changes to an HTML file. You get the CURRENT file and a list of changes that could not be applied because their <find> text does not exist in the file. For each change, locate the place in the CURRENT file it was meant for and answer with one <najm-patch> block holding <find>…</find><replace>…</replace> pairs. Each <find> must be copied character for character from the CURRENT file, short (a few lines) and unique in the file. Keep the intent of every change in full: when a change adds a function, a handler or a block, the <replace> must contain all of it. When a change is already present in the file, leave it out. Output only the <najm-patch> block, with no explanation.',
        prompt: `CHANGES THAT DID NOT APPLY:\n${left.map((p, i) => `--- change ${i + 1}\n<find>\n${p.find}\n</find>\n<replace>\n${p.replace}\n</replace>`).join('\n')}\n\nCURRENT FILE:\n${html}`,
      });
      const again = parsePatches(text);
      if (!again.length) break;
      const r = applyPatches(html, again);
      if (!r.applied) break;
      html = r.html; fixed += r.applied;
      // a change counts as landed when its new code is in the page now
      const norm = (x: string) => x.replace(/\s+/g, ' ').trim();
      const page = norm(html);
      left = left.filter((p) => { const want = norm(p.replace); return want.length > 0 && !page.includes(want.slice(0, 400)); });
      if (r.missed.length === 0 && again.length >= left.length) left = left.filter(() => false);
    } catch { break; }
  }
  return { html, fixed, left };
}
