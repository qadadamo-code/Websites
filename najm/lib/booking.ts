import { generateObject } from 'ai';
import { z } from 'zod';
import { FAST_MODEL, LIGHT_THINKING } from './models';
import { addDays, cairoNow, cairoToUtc, fromMin, normDate, normTime, toMin, weekday } from './cairo';

// Booking hours the owner sets in the Integrations tab (najm_integrations.booking).
// days: weekday (0 = Sunday) -> [open, close] in HH:MM, or null when closed. A close at or before the open means midnight.
export type BookingCfg = { enabled?: boolean; slot?: number; capacity?: number; lead?: number; days?: Record<string, [string, string] | null> };
export type Week = ([string, string] | null)[];

export const SLOT_CHOICES = [15, 20, 30, 45, 60, 90, 120];
export const clampSlot = (n: unknown) => (SLOT_CHOICES.includes(Number(n)) ? Number(n) : 30);
export const clampCap = (n: unknown) => Math.min(20, Math.max(1, Math.round(Number(n) || 1)));

/** The weekly hours saved by the owner, or null when none were set. */
export function weekFromCfg(cfg: BookingCfg | null | undefined): Week | null {
  const d = cfg?.days; if (!d || typeof d !== 'object') return null;
  const w: Week = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const v = d[String(i)];
    if (!Array.isArray(v) || v.length !== 2) return null;
    const a = normTime(v[0]), b = normTime(v[1]);
    return a && b ? [a, b] : null;
  });
  return w.some(Boolean) ? w : null;
}

/** When the owner set no hours: read them from the business memory text. Returns null unless the hours are stated clearly. */
export async function weekFromText(text: string): Promise<Week | null> {
  if (!text.trim()) return null;
  try {
    const { object } = await generateObject({
      model: FAST_MODEL,
      schema: z.object({
        stated: z.boolean().describe('true only if the text clearly states opening or appointment hours'),
        days: z.array(z.object({ open: z.string().nullable().describe('HH:MM 24h, or null if closed or unknown'), close: z.string().nullable().describe('HH:MM 24h; 00:00 for midnight') })).length(7).describe('index 0 = Sunday ... 6 = Saturday'),
      }),
      prompt: `Extract the weekly opening or appointment hours of a business in Egypt from the owner's notes below. Use 24-hour HH:MM. "يومياً" means every day. If the notes do not clearly give hours, set stated=false and every day to null. Never guess.\n\nNotes:\n"""${text.slice(0, 3000)}"""`,
      providerOptions: LIGHT_THINKING, maxOutputTokens: 1500,
    });
    if (!object.stated) return null;
    const w: Week = object.days.map((x) => { const a = normTime(x.open), b = normTime(x.close); return a && b ? [a, b] : null; });
    return w.some(Boolean) ? w : null;
  } catch { return null; }
}

export type Taken = { date?: string | null; time?: string | null }[];

/** Free start times on a date. Past times (with a lead in minutes), closed days and full slots are left out. */
export function freeSlots(ymd: string, week: Week, slot: number, capacity: number, taken: Taken, lead = 30, now = Date.now()): string[] {
  const hours = week[weekday(ymd)]; if (!hours) return [];
  const open = toMin(hours[0]); let close = toMin(hours[1]);
  if (close <= open) close = 24 * 60;
  const count = new Map<string, number>();
  for (const x of taken) { if (normDate(x.date) !== ymd) continue; const t = normTime(x.time); if (t) count.set(t, (count.get(t) || 0) + 1); }
  const out: string[] = [];
  for (let s = open; s + slot <= close; s += slot) {
    const hm = fromMin(s);
    if (cairoToUtc(ymd, hm).getTime() < now + lead * 60000) continue;
    if ((count.get(hm) || 0) >= capacity) continue;
    out.push(hm);
  }
  return out;
}

/** Up to `days` next dates (from today) that still have free times, for "when is the next free slot?". */
export function nextOpen(week: Week, slot: number, capacity: number, taken: Taken, lead = 30, days = 14) {
  const today = cairoNow().ymd; const out: { date: string; times: string[] }[] = [];
  for (let i = 0; i < days && out.length < 3; i++) { const d = addDays(today, i); const t = freeSlots(d, week, slot, capacity, taken, lead); if (t.length) out.push({ date: d, times: t.slice(0, 8) }); }
  return out;
}

/** Does this site take appointments? */
export function takesBookings(kind: string | null | undefined, cfg: BookingCfg | null | undefined, memoryText: string, siteText: string) {
  if (cfg?.enabled === false) return false;
  if (kind === 'booking' || weekFromCfg(cfg)) return true;
  return /حجز|احجز|موعد|مواعيد الحجز|book(ing)?\b|appointment|reserv/i.test(memoryText + ' ' + siteText.slice(0, 14000));
}
