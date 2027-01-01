import { generateText, Output } from 'ai';
import { z } from 'zod';
import { API, SB_ANON } from '@/lib/sb';

export const maxDuration = 60;
const MODEL = process.env.TAM_AI_MODEL || 'google/gemini-3-flash';
const hits = new Map<string, number[]>();

const Schema = z.object({
  trade_id: z.string().describe('one id from the trade list'),
  title: z.string().describe('short problem title, max 8 words, in the requested language'),
  description: z.string().describe('2-3 sentences a craftsman can act on: what is broken, where, how bad'),
  severity: z.enum(['low', 'medium', 'urgent']),
  parts: z.array(z.string()).describe('parts likely needed, may be empty'),
  est_min: z.number().describe('fair labour price low end in EGP for Cairo, 2027'),
  est_max: z.number(),
  safety: z.string().describe('one short safety tip if relevant, else empty'),
});

export async function POST(req: Request) {
  const token = req.headers.get('x-tam-token');
  if (!token) return Response.json({ error: 'AUTH' }, { status: 401 });
  // the token must be a live Tam session
  const me = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_ANON, Authorization: `Bearer ${SB_ANON}`, 'x-tam-token': token },
    body: JSON.stringify({ fn: 'tam_me' }) }).then((r) => r.json()).catch(() => null);
  if (!me?.data?.id) return Response.json({ error: 'AUTH' }, { status: 401 });
  const now = Date.now(); const h = (hits.get(me.data.id) || []).filter((t) => now - t < 3600e3);
  if (h.length >= 20) return Response.json({ error: 'LIMIT' }, { status: 429 });
  hits.set(me.data.id, [...h, now]);

  const body = await req.json().catch(() => ({}));
  const images: string[] = (Array.isArray(body.images) ? body.images : []).filter((u: string) => /^https:\/\/fxgljuswxeovwimfokml\.supabase\.co\/storage\//.test(u)).slice(0, 4);
  const text = String(body.text || '').slice(0, 1200);
  const lang = body.lang === 'en' ? 'English' : 'Egyptian Arabic';
  const trades: { id: string; en: string }[] = Array.isArray(body.trades) ? body.trades.slice(0, 40) : [];
  if (!images.length && text.length < 4) return Response.json({ error: 'EMPTY' }, { status: 400 });

  try {
    const { output } = await generateText({
      model: MODEL,
      output: Output.object({ schema: Schema }),
      system: `You are the intake assistant of Tam, an Egyptian marketplace for craftsmen (plumbers, electricians, carpenters, AC, marble, mechanics...).
Look at the customer's photos and words and write a job card a craftsman can price. Be concrete, never invent what you cannot see.
Trade ids: ${trades.map((t) => `${t.id} (${t.en})`).join(', ')}. Write title, description, parts and safety in ${lang}. Prices are labour only in Egyptian pounds.`,
      messages: [{ role: 'user', content: [
        ...images.map((u) => ({ type: 'image' as const, image: new URL(u) })),
        { type: 'text' as const, text: text || '(no text, photos only)' },
      ] }],
    });
    if (!trades.some((t) => t.id === output.trade_id)) output.trade_id = '';
    return Response.json({ data: output });
  } catch (e) {
    console.error('diagnose', e);
    return Response.json({ error: 'AI' }, { status: 502 });
  }
}
