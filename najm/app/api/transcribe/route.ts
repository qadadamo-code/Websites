import { generateText } from 'ai';
import { sbServer } from '@/lib/supabase/server';
import { VOICE_MODEL, gatewayErrorCode } from '@/lib/models';
import { allowStrict } from '@/lib/rateLimit';

export const maxDuration = 60;

export async function POST(req: Request) {
  // Speech-to-text costs money per call: signed-in accounts only.
  const { data: auth } = await (await sbServer()).auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  // No stars are charged here, so each account gets a budget of voice notes per hour.
  if (!(await allowStrict('transcribe:' + auth.user.id, 3600, 60))) return Response.json({ error: 'RATE' }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get('audio');
  if (!(file instanceof Blob) || file.size === 0) return Response.json({ error: 'NO_AUDIO' }, { status: 400 });
  if (file.size > 6 * 1024 * 1024) return Response.json({ error: 'TOO_LONG' }, { status: 413 });
  const data = new Uint8Array(await file.arrayBuffer());
  const mediaType = (file.type || 'audio/webm').split(';')[0];
  try {
    const { text } = await generateText({
      model: VOICE_MODEL,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Transcribe this voice note exactly as spoken, in the same language and dialect (Egyptian, Levantine, Gulf, Maghrebi Arabic, English, French, or any other). If the speaker mixes Arabic and English (common in Egypt), write Arabic words in Arabic script and English words in Latin letters. Keep dialect words as they are, do not translate, do not summarize, fix only obvious punctuation. Use Western digits 0-9. Output ONLY the transcript text.' },
          { type: 'file', data, mediaType },
        ],
      }],
    });
    return Response.json({ text: text.trim() });
  } catch (e) {
    console.error('transcribe failed', String((e as Error)?.message || e).slice(0, 300));
    return Response.json({ error: gatewayErrorCode(e) }, { status: 502 });
  }
}
