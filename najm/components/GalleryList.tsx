'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { SITES_ORIGIN } from '@/lib/env';

type G = { id: number; title: string; description: string; category: string; kind: string; uses: number; by: string };
export const GALLERY_CATS: [string, string, string][] = [['food', 'مطاعم ومقاهٍ', 'Food'], ['health', 'صحة وعيادات', 'Health'], ['beauty', 'تجميل', 'Beauty'], ['shop', 'متاجر', 'Shops'], ['services', 'خدمات', 'Services'], ['education', 'تعليم', 'Education'], ['realestate', 'عقارات', 'Real estate'], ['other', 'أخرى', 'Other']];

/** Community gallery: designs other Najm users offered and the team reviewed. Starting from one is free. */
export function GalleryList() {
  const { t } = useUI(); const router = useRouter();
  const [list, setList] = useState<G[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null); const [err, setErr] = useState('');
  useEffect(() => { sb().rpc('najm_gallery_list').then(({ data, error }) => setList(error ? [] : ((data as G[]) || []))); }, []);
  async function use(g: G) {
    setBusy(g.id); setErr('');
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.push('/login?next=/templates'); return; }
    const { data, error } = await s.rpc('najm_gallery_use', { p_id: g.id });
    setBusy(null);
    if (error || !data) { setErr(t('تعذّر إنشاء المشروع من القالب. حاول مرة أخرى.', 'Could not start a project from this template. Try again.')); return; }
    router.push('/build/' + data);
  }
  if (!list || list.length === 0) return null;
  return (
    <section className="gal">
      <h2>{t('معرض المجتمع', 'Community gallery')}</h2>
      <p className="muted">{t('تصاميم جاهزة شاركها مستخدمو نجم وراجعها فريقنا. ابدأ منها مجاناً ثم غيّر الاسم والمحتوى بالمحادثة.', 'Ready designs shared by Najm users and reviewed by our team. Start from one for free, then change the name and content by chat.')}</p>
      {err && <div className="err">{err}</div>}
      <div className="gal-grid">
        {list.map((g) => (
          <div key={g.id} className="gal-card">
            <iframe src={`${SITES_ORIGIN}/s/review/gallery/${g.id}`} title={g.title} loading="lazy" sandbox="allow-scripts" tabIndex={-1} />
            <div className="gal-b">
              <b>{g.title}</b>
              {g.description && <small className="muted">{g.description}</small>}
              <small className="muted">{t(GALLERY_CATS.find((c) => c[0] === g.category)?.[1] || '', GALLERY_CATS.find((c) => c[0] === g.category)?.[2] || '')} · {t('من', 'by')} {g.by} · {g.uses.toLocaleString('en-US')} {t('استخدام', 'uses')}</small>
              <div className="gal-act"><a className="btn btn-ghost sm" href={`${SITES_ORIGIN}/s/review/gallery/${g.id}`} target="_blank" rel="noopener">{t('معاينة', 'Preview')}</a><button className="btn btn-mint sm" disabled={busy === g.id} onClick={() => use(g)}>{busy === g.id ? t('جارٍ…', 'Starting…') : t('ابدأ منه', 'Use it')}</button></div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
