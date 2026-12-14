'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';
import { SITES_ORIGIN } from '@/lib/env';
import { GALLERY_LICENSES } from '@/components/GalleryList';

type Q = { id: number; title: string; description: string; category: string; status: string; uses: number; created_at: string; license?: string; rights_at?: string | null; rating?: number | null; ratings?: number };

/** Review queue for the community template gallery. */
export function AdminGallery() {
  const { t } = useUI();
  const [q, setQ] = useState<Q[] | null>(null); const [note, setNote] = useState<Record<number, string>>({}); const [pv, setPv] = useState<{ id: number; html: string } | null>(null);
  async function load() { const { data } = await sb().rpc('najm_admin_gallery_queue'); setQ((data as Q[]) || []); }
  useEffect(() => { load(); }, []);
  // pending templates are not public, so the admin preview loads the page with the admin session into a sandboxed frame (no access to this origin)
  async function preview(x: Q) { if (pv?.id === x.id) { setPv(null); return; } const { data } = await sb().rpc('najm_gallery_html', { p_id: x.id }); if (typeof data === 'string') setPv({ id: x.id, html: data }); }
  async function set(x: Q, status: string) { await sb().rpc('najm_admin_gallery', { p_id: x.id, p_status: status, p_note: note[x.id] || null }); load(); }
  if (!q || q.length === 0) return null;
  const S: Record<string, [string, string]> = { pending: ['بانتظار المراجعة', 'Pending'], live: ['منشور', 'Live'], hidden: ['مخفي', 'Hidden'] };
  return (
    <div className="card" style={{ padding: 18, marginBottom: 16 }}>
      <h3 style={{ margin: '0 0 8px' }}>{t('معرض القوالب', 'Template gallery')}</h3>
      <p className="muted" style={{ fontSize: 13, margin: '0 0 8px' }}>{t('تحقق قبل النشر من خلو القالب من بيانات حقيقية لعميل ومن انتحال علامة تجارية.', 'Before publishing, check the template has no real customer details and does not imitate a brand.')}</p>
      {q.map((x) => (
        <div key={x.id} style={{ borderTop: '1px solid var(--line)', padding: '10px 0', display: 'grid', gap: 6 }}>
          <div><b>{x.title}</b> <span className="muted">· {t(...(S[x.status] || [x.status, x.status]))} · {x.uses} {t('استخدام', 'uses')}{(x.ratings || 0) > 0 ? ` · ${x.rating}/5 (${x.ratings})` : ''}</span></div>
          <small className="muted">{t('الترخيص', 'Licence')}: {(() => { const l = GALLERY_LICENSES.find((y) => y[0] === (x.license || 'commercial')); return l ? t(l[1], l[2]) : x.license; })()} · {x.rights_at ? t('أكّد صاحبه ملكية الحقوق', 'Author confirmed the rights') : t('أُرسل قبل تأكيد الحقوق', 'Sent before the rights confirmation')}</small>
          {x.description && <small className="muted">{x.description}</small>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {x.status === 'live' ? <a className="btn sm" href={`${SITES_ORIGIN}/s/review/gallery/${x.id}`} target="_blank" rel="noopener">{t('معاينة', 'Preview')}</a> : <button className="btn sm" onClick={() => preview(x)}>{pv?.id === x.id ? t('إخفاء المعاينة', 'Hide preview') : t('معاينة', 'Preview')}</button>}
            <input style={{ flex: 1, minWidth: 160 }} placeholder={t('ملاحظة للكاتب (اختياري)', 'Note to the author (optional)')} value={note[x.id] || ''} onChange={(e) => setNote({ ...note, [x.id]: e.target.value })} />
            {x.status !== 'live' && <button className="btn sm" onClick={() => set(x, 'live')}>{t('انشر', 'Publish')}</button>}
            {x.status !== 'hidden' && <button className="btn sm" onClick={() => set(x, 'hidden')}>{t('أخفِ', 'Hide')}</button>}
          </div>
          {pv?.id === x.id && <iframe srcDoc={pv.html} sandbox="allow-scripts" title="preview" style={{ width: '100%', height: 480, border: '1px solid var(--line)', borderRadius: 12 }} />}
        </div>
      ))}
    </div>
  );
}
