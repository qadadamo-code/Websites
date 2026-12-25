import { FRANCO } from '@/lib/prompt';
import { streamText } from 'ai';
import { sbServer } from '@/lib/supabase/server';
import { FAST_MODEL, ACTION_CREDITS, LIGHT_THINKING, finishedWell } from '@/lib/models';
import { creditGuard } from '@/lib/credits';
import { charge, chargeKey, refund } from '@/lib/charge';
import { memoryBlock } from '@/lib/prompt';
import { stats } from '@/lib/report';

export const maxDuration = 60;

export async function POST(req: Request) {
  const { projectId, messages, mode } = (await req.json()) as { projectId: string; messages: { role: 'user' | 'assistant'; content: string }[]; mode?: string };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,name,memory,kind').eq('id', projectId).eq('owner', auth.user.id).single();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const blocked = await creditGuard(s, auth.user.id, ACTION_CREDITS.ask);
  if (blocked) return blocked;
  // charged before the answer streams; if the AI fails, the stars come back
  const payKey = chargeKey('ask');
  await charge(s, p.id, ACTION_CREDITS.ask, 'ask ' + p.id, payKey);
  let refunded = false;
  const giveBack = async () => { if (refunded) return; refunded = true; await refund(auth.user!.id, payKey, 'ask failed'); };
  const since = new Date(Date.now() - 90 * 864e5).toISOString();
  const { data: ev } = await s.from('najm_events').select('type,data,total,created_at').eq('project_id', p.id).gte('created_at', since).order('id', { ascending: false }).limit(1500);
  const events = ev || [];
  const compact = events.filter((e) => e.type !== 'visit').slice(0, 400).map((e) => ({ t: e.type, at: e.created_at.slice(0, 16), total: e.total, d: e.data }));
  const visitsByDay: Record<string, number> = {};
  events.filter((e) => e.type === 'visit').forEach((e) => { const d = e.created_at.slice(0, 10); visitsByDay[d] = (visitsByDay[d] || 0) + 1; });
  const system = mode === 'reviews'
    ? `You are "نجم" (Najm), the smart assistant, acting here as the reviews specialist of "${p.name}". Help the owner understand customer reviews and draft short, polite public replies in the reviewer's language (Egyptian colloquial Arabic by default). Western digits.`
    : `You are Najm's business analyst for "${p.name}". Answer the owner's questions using ONLY the data below (orders, bookings, reviews, WhatsApp hand-offs, visits from their published site, last 90 days, times are UTC; Cairo is UTC+2). Egyptian colloquial Arabic unless they write English. Be concrete: numbers, top items, trends, and one practical suggestion. If the data can't answer, say what is missing. Western digits 0-9. The owner's own limits come first: when they ask for specific numbers only, or say not to add or guess anything, answer with exactly that and nothing more (no suggestion, no extra advice). Always finish your last sentence.`;
  const result = streamText({
    model: FAST_MODEL,
    system: `${system}
${FRANCO}
${memoryBlock(p.memory)}
The business memory above is background only: mention a fact from it (a colour, a code, a phone number, a price) only when the question is about that fact.
Totals (90 days): ${JSON.stringify(stats(events))}
Visits per day: ${JSON.stringify(visitsByDay)}
Events newest first (JSON, t=type, d=data): ${JSON.stringify(compact).slice(0, 60000)}`,
    messages: (messages || []).slice(-12).map((m) => ({ role: m.role === 'assistant' ? 'assistant' as const : 'user' as const, content: String(m.content).slice(0, 2000) })),
    maxOutputTokens: 4000,
    providerOptions: LIGHT_THINKING,
    onError: async () => { await giveBack(); },
  });
  // The answer is passed through as it is written. If the model stops before it is done (out of room, or a failure in the
  // middle), the owner is told so in the answer itself and the stars go back: a cut answer is never left looking finished.
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      let got = '';
      try {
        for await (const piece of result.textStream) { got += piece; ctrl.enqueue(enc.encode(piece)); }
        const reason = await result.finishReason;
        if (!got.trim()) { await giveBack(); ctrl.enqueue(enc.encode('تعذّر إعداد الإجابة هذه المرة ولم تُخصم نجوم. اسأل مرة أخرى.')); }
        else if (!finishedWell(reason)) { await giveBack(); ctrl.enqueue(enc.encode('\n\n(توقفت الإجابة قبل أن تكتمل، وأُعيدت نجومها إلى رصيدك. اسأل مرة أخرى أو اطلب إجابة أقصر.)')); }
      } catch {
        await giveBack();
        ctrl.enqueue(enc.encode(got.trim() ? '\n\n(انقطعت الإجابة قبل أن تكتمل، وأُعيدت نجومها إلى رصيدك. اسأل مرة أخرى.)' : 'تعذّر إعداد الإجابة هذه المرة ولم تُخصم نجوم. اسأل مرة أخرى.'));
      }
      ctrl.close();
    },
  });
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
