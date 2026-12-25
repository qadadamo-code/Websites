import { sbAnon } from '@/lib/supabase/server';
import { cairoDate, cairoToUtc, normDate, normTime } from '@/lib/cairo';

export const dynamic = 'force-dynamic';

// Private calendar feed of a project's bookings (Google Calendar, Apple Calendar, Outlook subscribe to it).
// The token in the address is the only key; the owner can replace it from the Integrations tab.

type Ev = { id: number; data: Record<string, unknown>; status: string | null; created_at: string };

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const dateOnly = (ymd: string) => ymd.replace(/-/g, '');
const str = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)).trim().slice(0, 500);

/** RFC 5545 lines are at most 75 octets; longer ones continue on the next line after a space. */
function fold(line: string) {
  const enc = new TextEncoder(); const out: string[] = []; let cur = ''; let n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, '');
  if (!/^[a-f0-9]{32,64}$/.test(token)) return new Response('Not found', { status: 404 });
  const { data } = await sbAnon().rpc('najm_ics_feed', { p_token: token });
  const f = data as { name: string; address: string | null; slot: string | null; events: Ev[] } | null;
  if (!f) return new Response('Not found', { status: 404 });
  const minutes = Math.min(480, Math.max(15, Number(f.slot) || 60));
  const now = stamp(new Date());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Najm//Bookings//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc('حجوزات ' + f.name)}`, 'X-WR-TIMEZONE:Africa/Cairo', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const e of f.events || []) {
    const d = e.data || {};
    const day = normDate(d.date); const time = normTime(d.time);
    const who = str(d.name); const what = str(d.service || d.details || d.items);
    const summary = 'حجز' + (who ? ': ' + who : '') + (what ? '، ' + what : '') + (day ? '' : ' (الموعد غير محدد)');
    const desc = [who && `الاسم: ${who}`, str(d.phone) && `الهاتف: ${str(d.phone)}`, what && `الخدمة: ${what}`, str(d.notes || d.message) && `ملاحظات: ${str(d.notes || d.message)}`,
      !day && str(d.date) && `الموعد كما كُتب: ${str(d.date)} ${str(d.time)}`, d.request === true ? 'طلب بانتظار التأكيد' : ''].filter(Boolean).join('\n');
    lines.push('BEGIN:VEVENT', `UID:najm-booking-${e.id}@najm.theplanetco.com`, `DTSTAMP:${now}`, `CREATED:${stamp(new Date(e.created_at))}`);
    if (day && time) {
      const start = cairoToUtc(day, time);
      lines.push(`DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + minutes * 60000))}`);
    } else {
      const ymd = day || cairoDate(e.created_at);
      const [y, m, dd] = ymd.split('-').map(Number); const next = new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10);
      lines.push(`DTSTART;VALUE=DATE:${dateOnly(ymd)}`, `DTEND;VALUE=DATE:${dateOnly(next)}`);
    }
    lines.push(`SUMMARY:${esc(summary)}`);
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    if (f.address) lines.push(`LOCATION:${esc(str(f.address))}`);
    lines.push(`STATUS:${/^cancel/i.test(e.status || '') ? 'CANCELLED' : d.request === true ? 'TENTATIVE' : 'CONFIRMED'}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=300', 'content-disposition': 'inline; filename="bookings.ics"', 'x-robots-tag': 'noindex' },
  });
}
