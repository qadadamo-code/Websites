import { generateText } from 'ai';
import { sbServer } from '@/lib/supabase/server';
import { FAST_MODEL, LIGHT_THINKING } from '@/lib/models';
import { INTENTS, localIntent, REBUILD_RE, type Intent } from '@/lib/intent';
import { allowStrict } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';
export const maxDuration = 15;

const SYSTEM = `You sort one message that a business owner wrote to an AI website builder about a site that is ALREADY BUILT. The message may be in any Arabic dialect or English.
Answer with exactly one word from this list and nothing else:
ask = a question or a request for an explanation or advice; nothing on the site should change.
review = they want the site inspected and its problems listed, without changing it.
plan = they want a plan or options discussed before anything is changed.
fix = something is broken, wrong or not showing, and it should be repaired.
design = only the look should change (colours, fonts, spacing, layout, motion).
optimize = speed, search visibility or accessibility should improve, with the same look and content.
agent = a large job of many parts that should be carried out end to end without stopping.
build = they say in clear words that the WHOLE site must be made again from scratch.
edit = any other change or addition to the site.
When unsure between edit and anything else, answer edit. Never answer build unless the message itself clearly asks to start over.`;

/** POST {projectId, message}: the kind of work this message asks for, decided by Najm so the owner never picks a mode. Free. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; message?: string };
  if (!b.projectId || !/^[0-9a-f-]{36}$/i.test(b.projectId)) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,html').eq('id', b.projectId).single();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const text = String(b.message || '').slice(0, 3000);
  const local = localIntent(text, !!p.html);
  if (local.sure) return Response.json({ mode: local.mode, by: 'rule' });
  // The model call below is free for the owner, so each account gets a budget per hour; past it the builder keeps its own local reading.
  if (!(await allowStrict('intent:' + auth.user.id, 3600, 300))) return Response.json({ error: 'RATE' }, { status: 429 });
  try {
    const { text: out } = await generateText({ model: FAST_MODEL, abortSignal: AbortSignal.timeout(5000), providerOptions: LIGHT_THINKING, maxOutputTokens: 800, system: SYSTEM, prompt: `Message:\n"""${text}"""` });
    const word = (out || '').toLowerCase().match(/[a-z]+/g)?.find((w) => (INTENTS as string[]).includes(w)) as Intent | undefined;
    if (word && !(word === 'build' && !REBUILD_RE.test(text))) return Response.json({ mode: word, by: 'model' });
  } catch (e) {
    console.error('najm intent failed', String((e as Error)?.message || e).slice(0, 160));
  }
  return Response.json({ mode: local.mode, by: 'fallback' });
}
