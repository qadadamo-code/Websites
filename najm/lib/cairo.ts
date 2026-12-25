// Dates and times as the business sees them (Africa/Cairo, with its summer time), independent of the server's zone.
const TZ = 'Africa/Cairo';
const AR = '٠١٢٣٤٥٦٧٨٩';
const latin = (s: string) => s.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c)));
const pad = (n: number) => String(n).padStart(2, '0');

function parts(ms: number) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number };
}
const offsetMin = (ms: number) => { const p = parts(ms); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000) / 60000); };

/** Today in Cairo: date (YYYY-MM-DD), time (HH:MM) and weekday (0 = Sunday). */
export function cairoNow(ms = Date.now()) {
  const p = parts(ms);
  const ymd = `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  return { ymd, hm: `${pad(p.hour)}:${pad(p.minute)}`, dow: weekday(ymd) };
}
export const cairoDate = (iso: string | number | Date) => cairoNow(new Date(iso).getTime()).ymd;

/** The real instant of a Cairo wall-clock time. */
export function cairoToUtc(ymd: string, hm = '00:00'): Date {
  const [y, m, d] = ymd.split('-').map(Number); const [h, mi] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off = offsetMin(guess);
  let t = guess - off * 60000;
  const off2 = offsetMin(t);
  if (off2 !== off) t = guess - off2 * 60000;
  return new Date(t);
}
export function weekday(ymd: string) { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
export function addDays(ymd: string, n: number) { const [y, m, d] = ymd.split('-').map(Number); const x = new Date(Date.UTC(y, m - 1, d + n)); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; }

function validYmd(y: number, m: number, d: number) {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
}
/** A date written by a visitor or a site form (2026-12-24, 24/12/2026, 24-12-2026) as YYYY-MM-DD, or null. */
export function normDate(v: unknown): string | null {
  const s = latin(String(v ?? '')).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return validYmd(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return validYmd(+m[3], +m[2], +m[1]);
  return null;
}
/** A time (15:30, 3:30 PM, 3 م, 10 صباحاً) as HH:MM in 24 hours, or null. */
export function normTime(v: unknown): string | null {
  const s = latin(String(v ?? '')).trim().toLowerCase();
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|ص|م|صباح|مساء|ظهر|عصر|ليل)?/);
  if (!m) return null;
  let h = +m[1]; const mi = m[2] ? +m[2] : 0; const ap = m[3] || '';
  if (mi > 59 || h > 24) return null;
  const pm = /pm|p\.m\.|م|مساء|عصر|ليل/.test(ap) && !/صباح/.test(ap);
  const am = /am|a\.m\.|ص|صباح/.test(ap);
  if (/ظهر/.test(ap)) { if (h < 12) h += h <= 5 ? 12 : 0; }
  else if (pm && h < 12) h += 12;
  else if ((am || /ليل/.test(ap)) && h === 12) h = 0;
  if (h === 24) h = 0;
  return `${pad(h)}:${pad(mi)}`;
}
export const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const fromMin = (n: number) => `${pad(Math.floor(n / 60) % 24)}:${pad(n % 60)}`;
export const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
