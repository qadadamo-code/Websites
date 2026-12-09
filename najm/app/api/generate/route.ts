import { streamText } from 'ai';
import { sbServer } from '@/lib/supabase/server';
import { SYSTEM, briefMessage } from '@/lib/prompt';
import { COST } from '@/lib/plans';
import { MODEL } from '@/lib/env';

export const maxDuration = 300;

function extract(text: string) {
  const note = (text.match(/<najm-note>([\s\S]*?)<\/najm-note>/) || [])[1]?.trim() || '';
  const start = text.search(/<!DOCTYPE html>/i);
  const end = text.toLowerCase().lastIndexOf('</html>');
  const html = start >= 0 && end > start ? text.slice(start, end + 7) : '';
  return { note, html };
}

export async function POST(req: Request) {
  const { projectId, message } = (await req.json()) as { projectId: string; message?: string };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });

  const { data: project } = await s.from('najm_projects').select('*').eq('id', projectId).eq('owner', auth.user.id).single();
  if (!project) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const { data: profile } = await s.from('najm_profiles').select('credits,phone').eq('id', auth.user.id).single();

  const isEdit = !!project.html;
  const cost = isEdit ? COST.edit : COST.create;
  if (!profile || profile.credits < cost) return Response.json({ error: 'NO_CREDITS', credits: profile?.credits ?? 0 }, { status: 402 });

  const userText = (message || '').trim() || project.prompt || '';
  if (!userText) return Response.json({ error: 'EMPTY' }, { status: 400 });
  await s.from('najm_messages').insert({ project_id: project.id, owner: auth.user.id, role: 'user', content: userText });

  const messages = isEdit
    ? [{ role: 'user' as const, content: `Current website HTML:\n${project.html}\n\nRequested change from the owner:\n"""${userText}"""` }]
    : [{ role: 'user' as const, content: briefMessage(userText, project.kind, profile.phone) }];

  const result = streamText({
    model: MODEL,
    system: SYSTEM,
    messages,
    maxOutputTokens: 48000,
    onFinish: async ({ text }) => {
      const { note, html } = extract(text);
      if (!html) {
        await s.from('najm_messages').insert({ project_id: project.id, owner: auth.user!.id, role: 'assistant', content: 'تعذّر إكمال البناء هالمرة، جرّب كمان مرة (ما انخصم كريدت).' });
        return;
      }
      await s.from('najm_projects').update({ html, updated_at: new Date().toISOString() }).eq('id', project.id);
      await s.from('najm_messages').insert({ project_id: project.id, owner: auth.user!.id, role: 'assistant', content: note || 'تم.' });
      await s.rpc('najm_consume', { p_cost: cost, p_reason: (isEdit ? 'edit ' : 'build ') + project.id });
    },
  });
  result.consumeStream(); // finish + save even if the browser disconnects
  return result.toTextStreamResponse({ headers: { 'x-najm-cost': String(cost) } });
}
