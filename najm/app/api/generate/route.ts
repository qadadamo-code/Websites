import { streamText } from 'ai';
import { after } from 'next/server';
import { sbServer } from '@/lib/supabase/server';
import { SYSTEM, briefMessage, memoryBlock, SYSTEM_DB_DOC, playbookFor } from '@/lib/prompt';
import { modelChain, gatewayErrorCode, creditsFor, MODELS } from '@/lib/models';
import { creditGuard } from '@/lib/credits';
import { extract, withSuggest, withPlan } from '@/lib/extract';
import { cleanAttachments, attachmentParts, attachmentFooter } from '@/lib/attach';

export const maxDuration = 300;


export async function POST(req: Request) {
  const { projectId, message, model, attachments } = (await req.json()) as { projectId: string; message?: string; model?: string; attachments?: unknown };
  const atts = cleanAttachments(attachments);
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const uid = auth.user.id;

  const { data: project } = await s.from('najm_projects').select('*').eq('id', projectId).eq('owner', uid).single();
  if (!project) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { data: profile } = await s.from('najm_profiles').select('credits,phone').eq('id', uid).single();

  const isEdit = !!project.html;
  const chosenKey = model || project.model || 'auto';
  const cost = creditsFor(chosenKey);
  const blocked = await creditGuard(s, uid, cost);
  if (blocked || !profile) return blocked || Response.json({ error: 'NO_CREDITS' }, { status: 402 });

  const userText = (message || '').trim() || project.prompt || (atts.length ? 'استخدم المرفقات' : '');
  if (!userText) return Response.json({ error: 'EMPTY' }, { status: 400 });

  const chosen = chosenKey;
  if (model && model !== project.model) await s.from('najm_projects').update({ model }).eq('id', project.id);

  await s.from('najm_projects').update({ building_since: new Date().toISOString() }).eq('id', project.id);
  const { data: userMsg } = await s.from('najm_messages').insert({ project_id: project.id, owner: uid, role: 'user', content: userText + attachmentFooter(atts) }).select('id').single();

  const mem = memoryBlock(project.memory);
  const brief = isEdit
    ? `${playbookFor(project.kind)}\n\nCurrent website HTML:\n${project.html}\n${mem}${project.kind === 'system' ? SYSTEM_DB_DOC : ''}\nRequested change from the owner:\n"""${userText}"""`
    : briefMessage(userText, project.kind, profile.phone, project.memory);
  const extra = await attachmentParts(atts, userText);
  const messages = [{ role: 'user' as const, content: [{ type: 'text' as const, text: brief }, ...extra] }];

  const enc = new TextEncoder();
  let push: (t: string) => void = () => {};
  let close: () => void = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      push = (t) => { try { c.enqueue(enc.encode(t)); } catch { /* client left */ } };
      close = () => { try { c.close(); } catch { /* already closed */ } };
    },
  });

  const job = (async () => {
    let lastErr: unknown = null;
    for (const m of modelChain(chosen)) {
      let text = '';
      let failed = false;
      try {
        const result = streamText({ model: m, system: SYSTEM, messages, maxOutputTokens: 48000 });
        for await (const part of result.fullStream) {
          if (part.type === 'text-delta') { text += part.text; push(part.text); }
          else if (part.type === 'error') { lastErr = part.error; failed = true; break; }
        }
      } catch (e) { lastErr = e; failed = true; }
      if (failed && text.length < 200) { console.error('najm model failed', m, String((lastErr as Error)?.message || lastErr).slice(0, 300)); continue; }
      const { note, suggest, html, plan } = extract(text);
      if (!html) { lastErr = new Error('NO_HTML'); break; }
      await s.from('najm_projects').update({ html, updated_at: new Date().toISOString(), building_since: null }).eq('id', project.id);
      await s.from('najm_messages').insert({ project_id: project.id, owner: uid, role: 'assistant', content: withSuggest(withPlan(note || 'تم.', plan), suggest) });
      const usedKey = (Object.keys(MODELS) as (keyof typeof MODELS)[]).find((k) => MODELS[k].id === m);
      const charge = Math.min(cost, usedKey ? MODELS[usedKey].credits : cost);
      // najm_consume caps one call at 3,000 credits: split bigger charges (premium models) into parts
      for (let left = charge; left > 0; left -= 3000) {
        await s.rpc('najm_consume', { p_cost: Math.min(left, 3000), p_reason: (isEdit ? 'edit ' : 'build ') + project.id + ' ' + m });
      }
      close();
      return;
    }
    await s.from('najm_projects').update({ building_since: null }).eq('id', project.id);
    const code = gatewayErrorCode(lastErr);
    if (userMsg?.id) await s.from('najm_messages').delete().eq('id', userMsg.id);
    push(`\n<najm-error>${code}</najm-error>`);
    close();
  })();
  after(job);
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'x-najm-cost': String(cost) } });
}
