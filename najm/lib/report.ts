import { generateText } from 'ai';
import { FAST_MODEL, LIGHT_THINKING, finishedWell } from './models';
import { memoryBlock } from './prompt';

export type Ev = { type: string; data: Record<string, unknown>; total: number | null; at?: string; created_at?: string };

export function stats(events: Ev[]) {
  const by = (t: string) => events.filter((e) => e.type === t);
  const orders = by('order'), bookings = by('booking'), reviews = by('review'), visits = by('visit'), wa = by('whatsapp'), contacts = by('contact');
  const revenue = orders.reduce((s, e) => s + (Number(e.total) || 0), 0);
  const ratings = reviews.map((e) => Number((e.data as { rating?: number }).rating)).filter((n) => n > 0);
  return {
    orders: orders.length, revenue: Math.round(revenue), bookings: bookings.length, reviews: reviews.length,
    rating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
    visits: visits.length, whatsapp: wa.length + contacts.length,
  };
}

export function plainReport(name: string, s: ReturnType<typeof stats>, period: 'day' | 'week') {
  const when = period === 'week' ? 'الأسبوع' : 'اليوم';
  return [`ملخص ${when} لـ ${name}:`, `• ${s.orders} طلب${s.revenue ? ` بقيمة ${s.revenue.toLocaleString('en-US')} جنيه` : ''}`, `• ${s.bookings} حجز`, `• ${s.visits} زيارة للموقع`, `• ${s.whatsapp} رسالة واتساب`, s.reviews ? `• ${s.reviews} تقييم${s.rating ? `، المتوسط ${s.rating} من 5` : ''}` : ''].filter(Boolean).join('\n');
}

/** An AI note is kept only when it is whole: the model finished by itself, wrote enough, and did not stop mid-sentence. */
export function wholeNote(text: string, reason: unknown): string {
  const v = (text || '').trim();
  if (!finishedWell(reason) || v.length < 40) return '';
  return /[.!?؟…"»)\]]$/.test(v) ? v : '';
}

/** The numbers are always written by code, so a report is never missing them; the AI only adds what it noticed. */
export async function aiReport(name: string, memory: Record<string, string> | null, events: Ev[], period: 'day' | 'week') {
  const s = stats(events);
  const numbers = plainReport(name, s, period);
  const quiet = s.orders + s.bookings + s.reviews + s.whatsapp === 0;
  if (!events.length || quiet) return { body: numbers + (s.visits ? '\n\nفيه زيارات لكن لسه مفيش طلبات أو حجوزات أو رسائل. راجع إن زر الطلب أو الحجز ظاهر في أول الصفحة، وانشر الرابط على صفحاتك.' : '\n\nما في حركة جديدة. جرّب تنشر رابط موقعك على صفحاتك أو بإعلان صغير.'), stats: s };
  try {
    const sample = events.filter((e) => e.type !== 'visit').slice(-80).map((e) => ({ type: e.type, total: e.total, data: e.data }));
    const { text, finishReason } = await generateText({
      model: FAST_MODEL,
      maxOutputTokens: 2000,
      providerOptions: LIGHT_THINKING,
      prompt: `You add the insight part of a ${period === 'week' ? 'weekly' : 'nightly'} WhatsApp report for the owner of "${name}". The numbers are already written above your text, so do NOT repeat the totals and do not greet. Egyptian colloquial Arabic, warm, practical, Western digits, no emojis, max 8 short lines.
Write 2-3 insights taken only from the events (best sellers, busy times, repeated questions, low ratings), then ONE concrete suggestion for tomorrow, ending with a question that needs the owner's decision if relevant. Finish every sentence.
${memoryBlock(memory)}
The business memory is background only: do not suggest changing colours, codes, reference numbers or other details from it, and do not mention them unless an event is about them.
Numbers: ${JSON.stringify(s)}
Events (JSON): ${JSON.stringify(sample).slice(0, 12000)}`,
    });
    const note = wholeNote(text, finishReason);
    return { body: note ? numbers + '\n\n' + note : numbers, stats: s };
  } catch {
    return { body: numbers, stats: s };
  }
}
