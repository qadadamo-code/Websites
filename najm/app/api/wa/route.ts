import { generateText, generateObject, tool, stepCountIs } from 'ai';
import { z } from 'zod';
import { after } from 'next/server';
import { sbAnon } from '@/lib/supabase/server';
import { FAST_MODEL, VOICE_MODEL, MODELS } from '@/lib/models';
import { SYSTEM, memoryBlock, FRANCO, SYSTEM_DB_DOC } from '@/lib/prompt';
import { extract } from '@/lib/extract';
import { stats } from '@/lib/report';
import { waText, waImage, waMarkRead, waMedia, waButtons, verifySignature } from '@/lib/wa';
import { TOKEN_RE, deviceLabel } from '@/lib/otp';

export const maxDuration = 300;
const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://najm.theplanetco.com';
const SECRET = () => process.env.NAJM_CRON_SECRET || '';

// Meta webhook verification
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get('hub.mode') === 'subscribe' && u.searchParams.get('hub.verify_token') === process.env.WA_VERIFY_TOKEN && process.env.WA_VERIFY_TOKEN)
    return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
  return new Response('forbidden', { status: 403 });
}

type WaMsg = { from: string; id: string; type: string; text?: { body: string }; audio?: { id: string }; voice?: { id: string }; image?: { id: string; caption?: string }; interactive?: { button_reply?: { id?: string; title: string }; list_reply?: { title: string } }; button?: { text: string } };

export async function POST(req: Request) {
  const raw = await req.text();
  if (!(await verifySignature(raw, req.headers.get('x-hub-signature-256')))) return new Response('bad signature', { status: 401 });
  let body: { entry?: { changes?: { value?: { messages?: WaMsg[] } }[] }[] } = {};
  try { body = JSON.parse(raw); } catch { return new Response('ok'); }
  const msgs = (body.entry || []).flatMap((e) => (e.changes || []).flatMap((c) => c.value?.messages || []));
  for (const m of msgs) after(handle(m).catch((e) => console.error('wa handle', String(e).slice(0, 300))));
  return new Response('ok');
}

async function handle(m: WaMsg) {
  const sb = sbAnon();
  const phone = m.from;
  await waMarkRead(m.id);

  // 0. activation and sign-in confirmations (the sender's number is the proof)
  const bid = m.interactive?.button_reply?.id;
  if (bid === 'otp_yes' || bid === 'otp_no') {
    const { data: done } = await sb.rpc('najm_otp_confirm', { p_secret: SECRET(), p_phone: phone, p_yes: bid === 'otp_yes' });
    await waText(phone, !done ? 'انتهت صلاحية هذا الطلب. ابدأ من صفحة الدخول في نجم مجدداً.'
      : bid === 'otp_yes' ? 'تم تأكيد الدخول. عُد إلى نجم وستجد حسابك مفتوحاً.' : 'رُفض الطلب ولم يدخل أحد إلى حسابك.');
    return;
  }
  const tok = (m.text?.body || '').match(TOKEN_RE);
  if (tok) {
    const { data: r } = await sb.rpc('najm_otp_inbound', { p_secret: SECRET(), p_phone: phone, p_token: tok[1].toUpperCase() });
    const st = (r as { status?: string; ua?: string } | null)?.status;
    if (st === 'confirm') await waButtons(phone, `طلب دخول إلى حسابك في نجم من ${deviceLabel((r as { ua?: string }).ua)}.\n\nهل أنت من طلبه؟ إن لم تكن أنت فاضغط «لست أنا».`, [{ id: 'otp_yes', title: 'نعم، أنا' }, { id: 'otp_no', title: 'لست أنا' }]);
    else await waText(phone, st === 'verified' ? 'تم تأكيد رقمك. عُد إلى نجم وستجد حسابك مفعّلاً.'
      : st === 'no_account' ? `لا يوجد حساب مفعّل بهذا الرقم. أنشئ حسابك من ${SITE}/signup ثم فعّل رقمك.`
      : st === 'phone_used' ? 'هذا الرقم مفعّل على حساب آخر في نجم.'
      : st === 'mismatch' ? 'هذا الرمز طُلب لرقم آخر. أرسله من الرقم الذي كتبته في نجم.'
      : 'انتهت صلاحية هذا الرمز. اطلب رمزاً جديداً من صفحة نجم.');
    return;
  }

  // 1. message text (voice notes are transcribed: Arabic dialects, English, Franco)
  let text = m.text?.body || m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || m.button?.text || m.image?.caption || '';
  const audioId = m.audio?.id || m.voice?.id;
  if (audioId) {
    const media = await waMedia(audioId);
    if (media) {
      const { text: tr } = await generateText({ model: VOICE_MODEL, messages: [{ role: 'user', content: [
        { type: 'text', text: 'Transcribe this voice note exactly as spoken, same language and dialect. Arabic words in Arabic script, English words in Latin letters. Output only the transcript.' },
        { type: 'file', data: media.data, mediaType: media.mime },
      ] }] });
      text = tr.trim();
    }
  }
  if (!text) return;

  // 2. linking code
  const code = text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/^\s*(?:نجم|najm)?\s*(\d{6})\s*$/i);
  if (code) {
    const { data: ok } = await sb.rpc('najm_wa_verify', { p_secret: SECRET(), p_phone: phone, p_code: code[1] });
    await waText(phone, ok
      ? 'أهلاً فيك بفريق نجم! رقمك صار مربوط. معك ثريا للطلبات والحجوزات، وزهرة للتقييمات، وشهاب للأرقام والتقارير، وسُهى للتصاميم والإعلانات، ونجم لتعديل موقعك.\n\nجرّب تبعت: "شو الطلبات اليوم؟" أو "صممي إعلان للعرض" أو "غيّر سعر الكنافة لـ 130". وفيك تبعت فويس بأي لهجة.'
      : 'الكود مش صحيح أو خلص وقته. اطلب كود جديد من لوحة إدارة البزنس في نجم.');
    return;
  }

  // 3. who is this?
  const { data: ctx } = await sb.rpc('najm_wa_context', { p_secret: SECRET(), p_phone: phone });
  if (!ctx) { await waText(phone, `أهلاً! هاد رقم فريق نجم. عشان نشتغل معك، اربط رقمك من ${SITE}/dashboard، ادخل على "إدارة البزنس" وبعدها "واتساب".`); return; }
  const c = ctx as Ctx;
  if (!c.addon_until || new Date(c.addon_until) < new Date()) { await waText(phone, `اشتراك فريق نجم على واتساب مش مفعّل. فعّله من ${SITE}/billing?plan=wa وبنرجع نشتغل فوراً.`); return; }
  const { data: paid } = await sb.rpc('najm_wa_spend', { p_secret: SECRET(), p_user: c.user_id, p_kind: 'msg' });
  if (!paid) { await waText(phone, `خلصت رسائل الشهر. جدّد الإضافة من ${SITE}/billing?plan=wa`); return; }
  await sb.rpc('najm_wa_log_add', { p_secret: SECRET(), p_user: c.user_id, p_phone: phone, p_dir: 'in', p_agent: null, p_body: (audioId ? '[فويس] ' : '') + text });

  const { data: hist } = await sb.rpc('najm_wa_history', { p_secret: SECRET(), p_phone: phone });
  const history = ((hist || []) as { dir: string; body: string }[]).slice(0, -1).map((h) => ({ role: h.dir === 'in' ? 'user' as const : 'assistant' as const, content: h.body }));
  const p = c.project;
  const siteUrl = p?.slug ? `${SITE}/s/${p.slug}` : null;

  const tools = {
    switch_project: tool({
      description: 'Switch which of the owner\'s projects the team works on',
      inputSchema: z.object({ name: z.string().describe('project name as the owner said it') }),
      execute: async ({ name }) => {
        const hit = c.projects.find((x) => x.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(x.name.toLowerCase()));
        if (!hit) return { ok: false, projects: c.projects.map((x) => x.name) };
        await sb.rpc('najm_wa_set_project', { p_secret: SECRET(), p_phone: phone, p_project: hit.id });
        return { ok: true, now: hit.name };
      },
    }),
    make_ad: tool({
      description: 'Design a social media ad/post image with caption and SEND it to the owner on WhatsApp (by Suha the designer)',
      inputSchema: z.object({ topic: z.string(), format: z.enum(['post', 'story']).default('post'), language: z.enum(['ar', 'en', 'franco']).default('ar') }),
      execute: async ({ topic, format, language }) => {
        if (!p) return { ok: false, reason: 'no project' };
        const { data: d } = await sb.rpc('najm_wa_spend', { p_secret: SECRET(), p_user: c.user_id, p_kind: 'design' });
        if (!d) return { ok: false, reason: 'no designs left this month' };
        const lang = { ar: 'Egyptian colloquial Arabic', en: 'English', franco: 'Franco-Arabic (Arabizi)' }[language];
        const { object } = await generateObject({ model: FAST_MODEL, schema: z.object({ caption: z.string(), hashtags: z.array(z.string()), image_prompt: z.string() }),
          prompt: `Social ad for "${p.name}". Topic: ${topic}. ${memoryBlock(p.memory)} Caption in ${lang}, punchy, clear CTA, Western digits, no invented prices. image_prompt: detailed English description of a premium realistic advertising photo, no text in the image.` });
        const [w, h] = format === 'story' ? [1080, 1920] : [1080, 1350];
        const img = `https://image.pollinations.ai/prompt/${encodeURIComponent(object.image_prompt)}?width=${w}&height=${h}&nologo=true&seed=${Date.now() % 100000}`;
        const caption = `${object.caption}\n\n${object.hashtags.slice(0, 8).join(' ')}`;
        await waImage(phone, img, `سُهى: ${caption}`);
        return { ok: true, sent: true, caption };
      },
    }),
    edit_site: tool({
      description: 'Change the owner\'s website (prices, text, sections, colors). Costs 18 credits. Use only when the owner clearly asks for a change.',
      inputSchema: z.object({ change: z.string().describe('the requested change, in the owner\'s words') }),
      execute: async ({ change }) => {
        if (!p || !p.html_len) return { ok: false, reason: 'no website built yet' };
        const cost = MODELS.fast.credits;
        if (c.credits < cost) return { ok: false, reason: `not enough credits (needs ${cost})` };
        const { data: html } = await sb.rpc('najm_wa_html', { p_secret: SECRET(), p_project: p.id });
        const { text: out } = await generateText({ model: FAST_MODEL, system: SYSTEM, maxOutputTokens: 48000,
          messages: [{ role: 'user', content: `Current website HTML:\n${html}\n${memoryBlock(p.memory)}${p.kind === 'system' ? SYSTEM_DB_DOC : ''}\nRequested change from the owner:\n"""${change}"""` }] });
        const r = extract(out);
        if (!r.html) return { ok: false, reason: 'edit failed, no credits used' };
        const { data: ok } = await sb.rpc('najm_wa_spend', { p_secret: SECRET(), p_user: c.user_id, p_kind: `credits:${cost}` });
        if (!ok) return { ok: false, reason: `not enough credits (needs ${cost})` };
        await sb.rpc('najm_wa_save_html', { p_secret: SECRET(), p_project: p.id, p_html: r.html, p_note: r.note });
        return { ok: true, note: r.note, url: siteUrl };
      },
    }),
  };

  const s = stats((c.events || []).map((e) => ({ type: e.t, data: e.d, total: e.total })));
  const { text: reply } = await generateText({
    model: FAST_MODEL,
    stopWhen: stepCountIs(4),
    tools,
    maxOutputTokens: 900,
    system: `You are "فريق نجم" (Najm team), the owner's AI staff on WhatsApp for the business "${p?.name || 'no project yet'}". Owner: ${c.name || ''}.
The team, each answers in their speciality:
- ثريا (Thuraya): orders & bookings.  - زهرة (Zahra): reviews & reputation.  - شهاب (Shehab): numbers, sales, reports.
- سُهى (Suha): designs & ads (use make_ad).  - نجم (Najm): edits to the website (use edit_site).  - سهيل (Suhail) answers customers on the website chat (mention him only if relevant).
Write like a WhatsApp group: start each part with *Name:* in bold (WhatsApp *bold*). Usually ONE agent answers; at most two short voices. Keep it short (max ~8 lines), warm Egyptian/Levantine colloquial unless the owner writes English or Franco. Western digits 0-9. No emojis.
${FRANCO}
Use ONLY the data below for facts; if something is missing, say so and suggest what to add in the business memory. Never invent numbers.
After an edit, share the site link. If credits or designs are not enough, tell them to top up at ${SITE}/billing.
Project switch: owner's projects: ${c.projects.map((x) => x.name).join('، ') || 'none'}.
${memoryBlock(p?.memory || null)}
Site: ${siteUrl || 'not published'} | credits left: ${c.credits} | WhatsApp messages left: ${c.msgs_left} | designs left: ${c.designs_left}
Last 30 days: ${JSON.stringify(s)} | visits last 7 days: ${c.visits_7d}
Recent events newest first (t=type, d=data): ${JSON.stringify((c.events || []).slice(0, 80)).slice(0, 14000)}
Now (Cairo): ${new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo' })}`,
    messages: [...history, { role: 'user', content: text }],
  });
  const out = reply.trim() || '*نجم:* وصلت رسالتك، بس ما قدرت أفهمها منيح. فيك تعيدها بطريقة تانية؟';
  await waText(phone, out);
  await sb.rpc('najm_wa_log_add', { p_secret: SECRET(), p_user: c.user_id, p_phone: phone, p_dir: 'out', p_agent: 'team', p_body: out });
}

type Ctx = {
  user_id: string; name: string | null; credits: number; plan: string; addon_until: string | null; msgs_left: number; designs_left: number;
  project: { id: string; name: string; slug: string | null; kind: string; memory: Record<string, string> | null; published: boolean; html_len: number } | null;
  projects: { id: string; name: string; slug: string | null }[];
  events: { t: string; d: Record<string, unknown>; total: number | null; at: string }[];
  visits_7d: number;
};
