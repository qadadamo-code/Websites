'use client';
import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

// How the published site behaves for real visitors over the last 7 days: speed (Core Web Vitals, 75th percentile,
// the way Google measures it) and the script errors their browsers reported.

type Health = { samples: number; lcp: number | null; cls: number | null; inp: number | null; ttfb: number | null; mobile: number | null; errors: { message: string; source: string | null; count: number; last_at: string }[] };
// Google's thresholds: good / needs improvement / poor
const RATE: Record<string, [number, number]> = { lcp: [2500, 4000], cls: [0.1, 0.25], inp: [200, 500], ttfb: [800, 1800] };
const tone = (k: string, v: number | null) => (v == null ? '' : v <= RATE[k][0] ? 'good' : v <= RATE[k][1] ? 'mid' : 'bad');

export function HealthBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [h, setH] = useState<Health | null | false>(null);
  useEffect(() => { sb().rpc('najm_site_health', { p_project: projectId }).then(({ data, error }) => setH(error ? false : (data as Health))); }, [projectId]);
  if (h === false) return null;
  const tiles: [string, string, string, string][] = h ? [
    ['lcp', t('ظهور المحتوى الرئيسي', 'Main content shows'), h.lcp == null ? '—' : (h.lcp / 1000).toFixed(1) + 's', 'LCP'],
    ['inp', t('الاستجابة للضغط', 'Response to taps'), h.inp == null ? '—' : Math.round(h.inp) + 'ms', 'INP'],
    ['cls', t('ثبات الصفحة', 'Layout stability'), h.cls == null ? '—' : Number(h.cls).toFixed(2), 'CLS'],
    ['ttfb', t('سرعة الخادم', 'Server response'), h.ttfb == null ? '—' : Math.round(h.ttfb) + 'ms', 'TTFB'],
  ] : [];
  return (
    <div className="card db">
      <div className="db-top"><h3><Activity size={18} /> {t('صحة الموقع', 'Site health')}</h3><span className="muted sm">{h ? t(`آخر 7 أيام · ${h.samples} زيارة مقاسة${h.mobile != null ? ` · ${h.mobile}% من الجوال` : ''}`, `Last 7 days · ${h.samples} measured visits${h.mobile != null ? ` · ${h.mobile}% mobile` : ''}`) : '…'}</span></div>
      {h && h.samples === 0 && <p className="muted sm">{t('تظهر السرعة بعد أن يزور الناس الموقع المنشور.', 'Speed shows once people visit the published site.')}</p>}
      {h && h.samples > 0 && <div className="st-kpi hl">{tiles.map(([k, label, val, code]) => {
        const v = k === 'lcp' ? h.lcp : k === 'inp' ? h.inp : k === 'cls' ? h.cls : h.ttfb;
        return <div key={k} className={tone(k, v)}><b dir="ltr">{val}</b><span>{label} · {code}</span></div>;
      })}</div>}
      {h && <>
        <b className="sm">{t('أخطاء الصفحة', 'Page errors')}</b>
        {h.errors.length === 0 ? <p className="muted sm">{t('لم يبلّغ أي زائر عن خطأ.', 'No visitor reported an error.')}</p> : (
          <div className="db-log"><table><tbody>{h.errors.map((e, i) => <tr key={i}><td dir="ltr" title={e.source || ''}>{e.message}</td><td>{e.count}×</td><td>{new Date(e.last_at).toLocaleString()}</td></tr>)}</tbody></table></div>
        )}
        {h.errors.length > 0 && <p className="muted sm">{t('اطلب من نجم في المحرر: «أصلح هذا الخطأ» والصق نص الخطأ.', 'Ask Najm in the editor to fix it and paste the error text.')}</p>}
      </>}
    </div>
  );
}
