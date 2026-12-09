import { generateText } from 'ai';
import { FAST_MODEL } from './models';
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

export async function aiReport(name: string, memory: Record<string, string> | null, events: Ev[], period: 'day' | 'week') {
  const s = stats(events);
  const fallback = plainReport(name, s, period);
  if (!events.length) return { body: fallback + '\n\nما في حركة جديدة. جرّب تنشر رابط موقعك على صفحاتك أو بإعلان صغير.', stats: s };
  try {
    const sample = events.filter((e) => e.type !== 'visit').slice(-80).map((e) => ({ type: e.type, total: e.total, data: e.data }));
    const { text } = await generateText({
      model: FAST_MODEL,
      maxOutputTokens: 700,
      prompt: `You write a short ${period === 'week' ? 'weekly' : 'nightly'} WhatsApp report for the owner of "${name}". Egyptian colloquial Arabic, warm, practical, Western digits, no emojis except at most one at the start, max 12 lines.
Start with the key numbers, then 2-3 insights (best sellers, busy times, repeated questions, low ratings), then ONE concrete suggestion for tomorrow, ending with a question that needs the owner's decision if relevant.
${memoryBlock(memory)}
Numbers: ${JSON.stringify(s)}
Events (JSON): ${JSON.stringify(sample).slice(0, 12000)}`,
    });
    return { body: text.trim() || fallback, stats: s };
  } catch {
    return { body: fallback, stats: s };
  }
}
