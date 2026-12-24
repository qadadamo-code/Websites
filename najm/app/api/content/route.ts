import { generateObject } from 'ai';
import { z } from 'zod';
import { sbServer } from '@/lib/supabase/server';
import { FAST_MODEL, gatewayErrorCode, ACTION_CREDITS, LIGHT_THINKING } from '@/lib/models';
import { creditGuard } from '@/lib/credits';
import { charge, chargeKey } from '@/lib/charge';
import { memoryBlock } from '@/lib/prompt';
import { askedCount, askedSlides, askedBullets, askedOne, capLines, pickAds, BANS, TEXT_ONLY } from '@/lib/contentAsk';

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
  const ask = String(topic || '').slice(0, 1500);
  // The owner's own numbers win. An email or a Google ad is one piece unless they ask for more.
  const n = kind === 'slides' ? askedSlides(ask) || Math.min(Math.max(count || 8, 5), 12)
    : Math.min(Math.max(askedCount(ask) || (kind === 'google' || kind === 'email' || askedOne(ask) ? 1 : count || 3), 1), 6);
  const bullets = kind === 'slides' ? askedBullets(ask) : null;
  const social = ['post', 'story', 'ad', 'reel'].includes(kind) || !kind;
  const textOnly = kind !== 'slides' && TEXT_ONLY.test(ask);
  const noTags = !social || BANS.hashtags.test(ask), noCta = BANS.cta.test(ask);
  const base = `Business: "${p.name}".
Business description: ${p.prompt || ''}
${memoryBlock(p.memory)}
Topic / goal from the owner: ${ask || 'general awareness and orders'}
Write in ${LANGS[lang || 'ar'] || LANGS.ar}, native-sounding (not translated), unless the owner names another language in the topic. Western digits 0-9.
THE OWNER'S OWN LIMITS WIN over every default here: when the topic gives a number of items, a length in words or seconds, a number of points or scenes, or says what to leave out (links, numbers, hashtags, a call to action, contact details), follow it exactly.
Use the business memory only for facts this topic needs. Never insert unrelated numbers, codes, colours or contact details from it. Do not invent discounts or prices that are not in the business memory.
${noCta ? 'The owner asked for NO call to action: do not invite the reader to order, call, message or visit.' : ''}`;
  const save = async (items: unknown[]) => {
    await charge(s, p.id, ACTION_CREDITS.content, 'content ' + p.id, chargeKey('content'));
    const { data: saved } = await s.from('najm_content').insert({ project_id: p.id, owner: auth.user!.id, kind: kind || 'post', content: { topic, items } }).select('id').single();
    return Response.json({ items, contentId: saved?.id ?? null });
  };
  try {
    if (kind === 'google') {
      // Google's own limits are checked by code: the model writes spare lines and only the ones that fit are shown.
      const { object } = await generateObject({
        model: FAST_MODEL, providerOptions: LIGHT_THINKING,
        schema: z.object({ ads: z.array(z.object({ headlines: z.array(z.string()), descriptions: z.array(z.string()) })) }),
        prompt: `Write ${n} Google Search responsive ad${n > 1 ? 's' : ''}.
${base}
For each ad give 7 headlines of AT MOST 30 characters each (count every letter and space; aim for 18 to 28) and 4 descriptions of AT MOST 90 characters each (aim for 60 to 85). Each line is complete on its own, with no hashtags, no emoji, no exclamation marks repeated and no line breaks.`,
      });
      const items = (object.ads || []).slice(0, n).map((ad) => {
        const headlines = pickAds(ad.headlines, 30, 3), descriptions = pickAds(ad.descriptions, 90, 2);
        return { title: headlines.join(' | '), caption: descriptions.join('\n'), hashtags: [], image: '', image_prompt: '', format: 'ad', headlines, descriptions };
      }).filter((it) => it.headlines.length && it.descriptions.length);
      if (!items.length) return Response.json({ error: 'EMPTY' }, { status: 502 });
      return await save(items);
    }
    if (kind === 'email') {
      const { object } = await generateObject({
        model: FAST_MODEL, providerOptions: LIGHT_THINKING,
        schema: z.object({ emails: z.array(z.object({ subject: z.string(), greeting: z.string(), body: z.string(), signoff: z.string() })) }),
        prompt: `Write ${n} email draft${n > 1 ? 's' : ''} for the business to send to its existing customers.
${base}
Each email has: subject (under 50 characters), greeting (one short line), body (80 to 140 words unless the owner gave a length, plain paragraphs), signoff (a closing line and the business name). No hashtags anywhere. ${noCta ? '' : 'One clear call to action inside the body, unless the owner ruled it out.'} This is only a draft: nothing is sent.`,
      });
      const items = (object.emails || []).slice(0, n).map((e) => {
        const email = { subject: e.subject.trim(), greeting: e.greeting.trim(), body: e.body.replace(/#[^\s#]+/g, '').trim(), signoff: e.signoff.trim() };
        return { title: email.subject, caption: [email.greeting, email.body, email.signoff].filter(Boolean).join('\n\n'), hashtags: [], image: '', image_prompt: '', format: 'post', email };
      }).filter((it) => it.email.subject && it.email.body);
      if (!items.length) return Response.json({ error: 'EMPTY' }, { status: 502 });
      return await save(items);
    }
  const kinds: Record<string, string> = {
    post: 'Instagram/Facebook feed posts', story: 'Instagram stories (very short text overlays + caption)', ad: 'Meta ads (primary text, headline in title, clear CTA)', reel: 'Reel/TikTok ideas (hook in title, scene-by-scene script in caption)', blog: 'blog articles for the business website (search-friendly title in title; caption = the full article, 350 to 500 words unless the owner gave a length, with 3 or 4 short subheadings each on its own line, practical and specific to this business; format "post")', google: 'Google Search ads (title = exactly 3 headlines of at most 30 characters each separated by " | "; caption = 2 descriptions of at most 90 characters each on separate lines; format "ad")', slides: 'slides of one presentation deck, in order. When the owner named a subject, the deck is about that subject; otherwise it is a sales or company profile deck (cover, problem or need, what the business offers, how it works, why choose it, proof or numbers only if they are in the business memory, offer, contact). Each item is ONE slide: title = the slide heading under 60 characters; caption = ' + (bullets ? 'exactly ' + bullets : '2 to 5') + ' short bullet points, one per line, no bullet symbols; hashtags = empty list; image_prompt = a photo that fits the slide; format "post"', email: 'marketing emails to existing customers (title = subject line under 50 characters; caption = the email body, 80 to 140 words, greeting, one clear offer or news item, one call to action; format "post")' };
    const { object } = await generateObject({
      model: FAST_MODEL, providerOptions: LIGHT_THINKING,
      schema,
      prompt: `Create exactly ${n} ${kinds[kind] || kinds.post}.
${base}
${social ? `Punchy marketing copy${noCta ? '' : ' with a clear call to action (order on WhatsApp / visit the site) unless the owner ruled it out'}. ${noTags ? 'hashtags = empty list.' : '5-8 relevant hashtags (Arabic + English).'}` : 'hashtags = empty list.'}`,
    });
    const items = object.items.slice(0, n).map((it, i) => ({
      ...it,
      caption: kind === 'slides' ? capLines(it.caption, bullets) : it.caption,
      hashtags: noTags ? [] : it.hashtags,
      image: textOnly ? '' : `https://image.pollinations.ai/prompt/${encodeURIComponent(it.image_prompt)}?width=${it.format === 'story' || it.format === 'reel' ? 720 : 1080}&height=${it.format === 'story' || it.format === 'reel' ? 1280 : 1080}&nologo=true&seed=${Date.now() % 100000 + i}`,
    }));
    return await save(items);
  } catch (e) {
    return Response.json({ error: gatewayErrorCode(e) }, { status: 502 });
  }
}
