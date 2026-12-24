import { generateObject } from 'ai';
import { z } from 'zod';
import { sbServer } from '@/lib/supabase/server';
import { FAST_MODEL, gatewayErrorCode, ACTION_CREDITS } from '@/lib/models';
import { creditGuard } from '@/lib/credits';
import { charge, chargeKey } from '@/lib/charge';
import { memoryBlock } from '@/lib/prompt';
import { askedCount, TEXT_ONLY } from '@/lib/contentAsk';

export const maxDuration = 90;

const schema = z.object({
  items: z.array(z.object({
    title: z.string(),
    caption: z.string(),
    hashtags: z.array(z.string()),
    image_prompt: z.string().describe('Detailed English description of a realistic photo for this post'),
    format: z.enum(['post', 'story', 'ad', 'reel']),
  })),
});

export async function POST(req: Request) {
  const { projectId, kind, topic, count, lang } = (await req.json()) as { projectId: string; kind: string; topic?: string; count?: number; lang?: string };
  const LANGS: Record<string, string> = { ar: 'natural Egyptian colloquial Arabic (Arabic script)', en: 'natural, punchy English', franco: 'Franco-Arabic / Arabizi (Egyptian colloquial written in Latin letters with digits like 3, 7, 2, 5, e.g. "3ayez tetlob? kalemna 3al WhatsApp")' };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,name,memory,prompt,kind').eq('id', projectId).eq('owner', auth.user.id).single();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const blocked = await creditGuard(s, auth.user.id, ACTION_CREDITS.content);
  if (blocked) return blocked;
  const n = kind === 'slides' ? Math.min(Math.max(count || 8, 5), 12) : Math.min(Math.max(askedCount(topic) || count || 3, 1), 6);
  const textOnly = kind !== 'slides' && TEXT_ONLY.test(String(topic || ''));
  const kinds: Record<string, string> = { post: 'Instagram/Facebook feed posts', story: 'Instagram stories (very short text overlays + caption)', ad: 'Meta ads (primary text, headline in title, clear CTA)', reel: 'Reel/TikTok ideas (hook in title, scene-by-scene script in caption)', blog: 'blog articles for the business website (search-friendly title in title; caption = the full article, 350 to 500 words, with 3 or 4 short subheadings each on its own line, practical and specific to this business; format "post")', google: 'Google Search ads (title = exactly 3 headlines of at most 30 characters each separated by " | "; caption = 2 descriptions of at most 90 characters each on separate lines; format "ad")', slides: 'slides of one presentation deck about the business, in order (a sales or company profile deck: cover, problem or need, what the business offers, how it works, why choose it, proof or numbers only if they are in the business memory, offer, contact). Each item is ONE slide: title = the slide heading under 60 characters; caption = 2 to 5 short bullet points, one per line, no bullet symbols; hashtags = empty list; image_prompt = a photo that fits the slide; format "post"', email: 'marketing emails to existing customers (title = subject line under 50 characters; caption = the email body, 80 to 140 words, greeting, one clear offer or news item, one call to action; format "post")' };
  try {
    const { object } = await generateObject({
      model: FAST_MODEL,
      schema,
      prompt: `Create exactly ${n} ${kinds[kind] || kinds.post} for the business "${p.name}".
Business description: ${p.prompt || ''}
${memoryBlock(p.memory)}
Topic / goal from the owner: ${topic || 'general awareness and orders'}
Write the copy in ${LANGS[lang || 'ar'] || LANGS.ar}, native-sounding marketing copy (not translated), punchy, with a clear call to action (order on WhatsApp / visit the site). Western digits 0-9. 5-8 relevant hashtags (Arabic + English). Do not invent discounts or prices that are not in the business memory.`,
    });
    const items = object.items.slice(0, n).map((it, i) => ({
      ...it,
      image: textOnly ? '' : `https://image.pollinations.ai/prompt/${encodeURIComponent(it.image_prompt)}?width=${it.format === 'story' || it.format === 'reel' ? 720 : 1080}&height=${it.format === 'story' || it.format === 'reel' ? 1280 : 1080}&nologo=true&seed=${Date.now() % 100000 + i}`,
    }));
    await charge(s, p.id, ACTION_CREDITS.content, 'content ' + p.id, chargeKey('content'));
    const { data: saved } = await s.from('najm_content').insert({ project_id: p.id, owner: auth.user.id, kind: kind || 'post', content: { topic, items } }).select('id').single();
    return Response.json({ items, contentId: saved?.id ?? null });
  } catch (e) {
    return Response.json({ error: gatewayErrorCode(e) }, { status: 502 });
  }
}
