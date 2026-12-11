import { generateText } from 'ai';
import { sbServer } from '@/lib/supabase/server';
import { FAST_MODEL, gatewayErrorCode, ACTION_CREDITS } from '@/lib/models';
import { memoryBlock } from '@/lib/prompt';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const outline = (html: string) => html.replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 7000);

/** POST {projectId, message}: discuss a change with Najm before building it. Answers with a short plan, never changes the site. Open before the first build, then paid plans. Small fixed cost. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; message?: string; chatId?: string; private?: boolean; mode?: string };
  // Ask mode: questions about the site and its code are answered from the page itself; nothing changes.
  const ask = b.mode === 'ask';
  const priv = b.private === true;
  const message = String(b.message || '').trim().slice(0, 4000);
  if (!b.projectId || !message) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const uid = auth.user.id;
  const [{ data: p }, { data: payer }] = await Promise.all([
    s.from('najm_projects').select('id,owner,name,kind,prompt,memory,html').eq('id', b.projectId).single(),
    s.rpc('najm_payer', { p_project: b.projectId }),
  ]);
  const prof = payer as { credits: number; plan: string; plan_expires_at: string | null; is_admin: boolean } | null;
  if (!p || !prof) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const paid = prof.is_admin || (prof.plan && prof.plan !== 'free' && (!prof.plan_expires_at || new Date(prof.plan_expires_at) > new Date()));
  // Before the first build anyone may plan; after it, planning is for paid plans.
  if (!paid && p.html) return Response.json({ error: 'PLAN_REQUIRED' }, { status: 402 });
  const cost = ask ? ACTION_CREDITS.ask : ACTION_CREDITS.chat;
  if ((prof.credits ?? 0) < cost) return Response.json({ error: 'NO_CREDITS', credits: prof.credits ?? 0 }, { status: 402 });
  const { data: hist } = await s.from('najm_messages').select('role,content').eq('project_id', p.id).order('id', { ascending: false }).limit(6);
  const history = (hist || []).reverse().map((m) => `${m.role === 'user' ? 'Owner' : 'Najm'}: ${String(m.content).replace(/<najm-[^>]*>[\s\S]*?<\/najm-[^>]*>/g, '').slice(0, 600)}`).join('\n');
  try {
    const { text } = await generateText({
      model: FAST_MODEL,
      system: ask ? `You are Najm, an AI website and system builder, in ASK MODE. The owner asks a question about their site, its content, its code or how something works. Answer from the page code and context below only. You do not change anything: never output a full page, never claim that something was changed, and never invent facts that are not in the page or context.
Reply in the same language and dialect the owner writes in (Arabic, Egyptian, Gulf, English or Franco). Western digits 0-9. Plain text, short paragraphs; a short code snippet is allowed only when the owner asks about code. If the answer suggests a change, end with one line the owner can send in Build mode to make it. Keep it under 220 words.` : `You are Najm, an AI website and system builder. The owner wants to DISCUSS before anything is built. You do not change the site in this reply and you must not output HTML, code, or claim that anything was changed.
Reply in the same language and dialect the owner writes in (Arabic, Egyptian, Gulf, English or Franco). Western digits 0-9. Plain text only: no markdown symbols, no tables.
Answer the question or request directly, then give a short numbered plan of at most 6 steps describing exactly what you would change or build and where on the page. If something essential is unknown, ask at most 2 short questions at the end. Never mention prices, stars or cost. Never invent facts about the business that are not in the context. Keep it under 170 words.`,
      prompt: `Project: "${p.name}" (${p.kind || 'website'})
Original brief: ${String(p.prompt || '').slice(0, 1500)}
${memoryBlock(p.memory)}
${p.html ? (ask ? 'Current page code (may be cut):\n' + p.html.replace(/<svg\b[\s\S]*?<\/svg>/gi, '<svg/>').slice(0, 60000) : 'Visible text of the current page:\n' + outline(p.html)) : 'Nothing is built yet.'}

Recent conversation:
${history || '(none)'}

Owner now says: """${message}"""`,
    });
    const reply = text.replace(/<[^>]+>/g, '').trim().slice(0, 3000);
    if (!reply) return Response.json({ error: 'EMPTY' }, { status: 502 });
    if (p.owner === uid) await s.rpc('najm_consume', { p_cost: cost, p_reason: (ask ? 'ask ' : 'plan ') + p.id });
    else await s.rpc('najm_consume_for', { p_project: p.id, p_cost: cost, p_reason: 'plan ' + p.id + ' member' });
    if (!priv) {
      let inChat: { chat_id?: string } = {};
      if (typeof b.chatId === 'string' && /^[0-9a-f-]{36}$/i.test(b.chatId)) {
        const { data: c } = await s.from('najm_chats').select('id').eq('id', b.chatId).eq('project_id', p.id).maybeSingle();
        if (c?.id) inChat = { chat_id: c.id };
      }
      await s.from('najm_messages').insert({ project_id: p.id, owner: uid, role: 'user', content: message, ...inChat });
      await s.from('najm_messages').insert({ project_id: p.id, owner: uid, role: 'assistant', content: reply, ...inChat });
    }
    return Response.json({ reply, cost });
  } catch (e) {
    return Response.json({ error: gatewayErrorCode(e) }, { status: 502 });
  }
}
