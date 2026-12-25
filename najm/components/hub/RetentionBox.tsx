'use client';
import { useEffect, useState } from 'react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

const OPTS: [number | null, string, string][] = [[null, 'احتفظ بها دائماً', 'Keep forever'], [30, 'شهر', '1 month'], [90, '3 أشهر', '3 months'], [180, '6 أشهر', '6 months'], [365, 'سنة', '1 year'], [730, 'سنتان', '2 years']];

/** How long the site keeps visitor messages, WhatsApp clicks, visits, bookings and click maps. Orders and reviews stay. */
export function RetentionBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [days, setDays] = useState<number | null | undefined>(undefined);
  const [msg, setMsg] = useState('');
  useEffect(() => { sb().from('najm_projects').select('retain_days').eq('id', projectId).single().then(({ data, error }) => setDays(error ? undefined : ((data as { retain_days: number | null } | null)?.retain_days ?? null))); }, [projectId]);
  if (days === undefined) return null;
  async function pick(v: number | null) {
    setMsg('');
    const { error } = await sb().rpc('najm_set_retention', { p_project: projectId, p_days: v });
    if (error) return setMsg(t('تعذّر الحفظ. هذا الإعداد لصاحب المشروع فقط.', 'Could not save. Only the project owner can change this.'));
    setDays(v); setMsg(t('حُفظ.', 'Saved.'));
  }
  return (
    <div className="card dm">
      <h3>{t('مدة الاحتفاظ بالبيانات', 'Data retention')}</h3>
      <p className="muted">{t('اختر كم يحتفظ موقعك برسائل الزوار ونقرات واتساب والزيارات والحجوزات وخرائط النقر. يُحذف الأقدم كل ليلة تلقائياً، ولا تُحذف الطلبات ولا التقييمات.', 'Choose how long your site keeps visitor messages, WhatsApp clicks, visits, bookings and click maps. Older ones are deleted every night. Orders and reviews are never deleted.')}</p>
      <select className="mb-role" value={days === null ? '' : String(days)} onChange={(e) => pick(e.target.value ? Number(e.target.value) : null)} aria-label={t('المدة', 'Period')}>
        {OPTS.map(([v, ar, en]) => <option key={String(v)} value={v === null ? '' : String(v)}>{t(ar, en)}</option>)}
      </select>
      {msg && <span className="muted" style={{ marginInlineStart: 8 }}>{msg}</span>}
    </div>
  );
}
