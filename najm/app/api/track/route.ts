import { after } from 'next/server';
import { sbAnon } from '@/lib/supabase/server';
import { waNotify, waReady } from '@/lib/wa';

const LABEL: Record<string, string> = { order: 'طلب جديد', booking: 'حجز جديد', review: 'تقييم جديد' };

function summary(type: string, data: Record<string, unknown>, total: number | null) {
  const pick = (k: string) => (data[k] != null && String(data[k]).trim() ? String(data[k]).slice(0, 200) : '');
  const parts = [pick('name') && `الاسم: ${pick('name')}`, pick('phone') && `الرقم: ${pick('phone')}`, pick('items') || pick('details') || pick('message') || pick('value'),
    pick('date') && `الموعد: ${pick('date')} ${pick('time')}`, pick('rating') && `التقييم: ${pick('rating')} من 5`, total ? `الإجمالي: ${total} جنيه` : ''].filter(Boolean);
  return parts.join('\n');
}

export async function POST(req: Request) {
  try {
    const { slug, type, data, total } = await req.json();
    if (typeof slug !== 'string' || typeof type !== 'string') return Response.json({ ok: false }, { status: 400 });
    const num = typeof total === 'number' && isFinite(total) ? total : null;
    const d = data && typeof data === 'object' ? data : { value: String(data ?? '') };
    await sbAnon().rpc('najm_track', { p_slug: slug, p_type: type, p_data: d, p_total: num });
    if (LABEL[type] && waReady() && process.env.NAJM_CRON_SECRET) {
      after(async () => {
        const { data: rows } = await sbAnon().rpc('najm_wa_owner_for_slug', { p_secret: process.env.NAJM_CRON_SECRET, p_slug: slug });
        for (const r of (rows || []) as { phone: string; project_name: string }[]) {
          const who = type === 'review' ? 'زهرة' : 'ثريا';
          await waNotify(r.phone, `*${who}:* ${LABEL[type]} على ${r.project_name}\n${summary(type, d, num)}`.trim());
        }
      });
    }
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }, { status: 400 }); }
}
