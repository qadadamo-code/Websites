'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { Star } from 'lucide-react';
import { SITES_ORIGIN } from '@/lib/env';

type G = { id: number; title: string; description: string; category: string; kind: string; uses: number; by: string; price?: number; owned?: boolean; license?: string; rating?: number | null; ratings?: number; my_stars?: number | null; can_rate?: boolean };
/** Template licences an author picks when sending a design to the gallery. Neither allows reselling the template itself. */
export const GALLERY_LICENSES: [string, string, string][] = [
  ['commercial', 'تجاري: لمواقعك ومواقع عملائك، دون إعادة بيع القالب نفسه', 'Commercial: your sites and your clients\' sites, no reselling the template itself'],
  ['personal', 'شخصي: لمواقعك أنت فقط، لا لمواقع العملاء ولا لإعادة البيع', 'Personal: your own sites only, not client sites or resale'],
];
export const GALLERY_CATS: [string, string, string][] = [['food', 'مطاعم ومقاهٍ', 'Food'], ['health', 'صحة وعيادات', 'Health'], ['beauty', 'تجميل', 'Beauty'], ['shop', 'متاجر', 'Shops'], ['services', 'خدمات', 'Services'], ['education', 'تعليم', 'Education'], ['realestate', 'عقارات', 'Real estate'], ['other', 'أخرى', 'Other']];

/** Community gallery: designs other Najm users offered and the team reviewed. Most are free; a creator may price one
 *  in stars, paid once, after which the buyer can start from it as often as they like. */
export function GalleryList() {
  const { t } = useUI(); const router = useRouter();
  const [list, setList] = useState<G[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null); const [err, setErr] = useState(''); const [ask, setAsk] = useState<number | null>(null);
  const [rate, setRate] = useState<{ id: number; stars: number; comment: string } | null>(null); const [ok, setOk] = useState('');
  useEffect(() => { sb().rpc('najm_gallery_list').then(({ data, error }) => setList(error ? [] : ((data as G[]) || []))); }, []);
  async function use(g: G) {
    setBusy(g.id); setErr('');
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.push('/login?next=/templates'); return; }
    if ((g.price || 0) > 0 && !g.owned) {
      if (ask !== g.id) { setAsk(g.id); setBusy(null); return; } // first press shows the price; the second one buys
      setAsk(null);
      const { error: be } = await s.rpc('najm_gallery_buy', { p_id: g.id });
      if (be) { setBusy(null); setErr(/NO_CREDITS/.test(be.message) ? t(`رصيدك أقل من ${g.price} نجمة. اشحن رصيدك ثم اشترِ القالب.`, `Your balance is under ${g.price} stars. Top up, then buy the template.`) : t('تعذّر شراء القالب. لم يُخصم شيء من رصيدك.', 'Could not buy the template. Nothing was taken from your balance.')); return; }
      setList((x) => x && x.map((y) => (y.id === g.id ? { ...y, owned: true } : y)));
      window.dispatchEvent(new Event('najm-credits'));
    }
    const { data, error } = await s.rpc('najm_gallery_use', { p_id: g.id });
    setBusy(null);
    if (error || !data) { setErr(t('تعذّر إنشاء المشروع من القالب. حاول مرة أخرى.', 'Could not start a project from this template. Try again.')); return; }
    router.push('/build/' + data);
  }
  async function saveRating() {
    if (!rate || rate.stars < 1) return;
    setErr(''); setOk('');
    const { data, error } = await sb().rpc('najm_gallery_rate', { p_id: rate.id, p_stars: rate.stars, p_comment: rate.comment });
    if (error) { setErr(/USE_FIRST/.test(error.message) ? t('يمكنك تقييم القالب بعد أن تبدأ منه مشروعاً.', 'You can rate a template after starting a project from it.') : t('تعذّر حفظ التقييم. حاول مرة أخرى.', 'Could not save the rating. Try again.')); return; }
    const r = data as { rating: number; ratings: number };
    setList((x) => x && x.map((y) => (y.id === rate.id ? { ...y, rating: r.rating, ratings: r.ratings, my_stars: rate.stars } : y)));
    setRate(null); setOk(t('شكراً، حُفظ تقييمك. الملاحظة المكتوبة تصل لصاحب القالب فقط.', 'Thanks, your rating is saved. A written note goes to the template author only.'));
  }
  const lic = (k?: string) => { const l = GALLERY_LICENSES.find((x) => x[0] === (k || 'commercial')) || GALLERY_LICENSES[0]; return t(l[1], l[2]); };
  if (!list || list.length === 0) return null;
  return (
    <section className="gal">
      <h2>{t('معرض المجتمع', 'Community gallery')}</h2>
      <p className="muted">{t('تصاميم جاهزة شاركها مستخدمو نجم وراجعها فريقنا. أغلبها مجاني، وبعضها بسعر بالنجوم تدفعه مرة واحدة. ابدأ منها ثم غيّر الاسم والمحتوى بالمحادثة.', 'Ready designs shared by Najm users and reviewed by our team. Most are free; some cost stars, paid once. Start from one, then change the name and content by chat.')}</p>
      {err && <div className="err">{err}</div>}{ok && <div className="ok">{ok}</div>}
      <div className="gal-grid">
        {list.map((g) => (
          <div key={g.id} className="gal-card">
            <iframe src={`${SITES_ORIGIN}/s/review/gallery/${g.id}`} title={g.title} loading="lazy" sandbox="allow-scripts" tabIndex={-1} />
            <div className="gal-b">
              <b>{g.title}{(g.price || 0) > 0 && <span className={'gal-price' + (g.owned ? ' own' : '')}>{g.owned ? t('مملوك لك', 'Yours') : t(`${g.price} نجمة`, `${g.price} stars`)}</span>}</b>
              {g.description && <small className="muted">{g.description}</small>}
              <small className="muted">{t(GALLERY_CATS.find((c) => c[0] === g.category)?.[1] || '', GALLERY_CATS.find((c) => c[0] === g.category)?.[2] || '')} · {t('من', 'by')} {g.by} · {g.uses.toLocaleString('en-US')} {t('استخدام', 'uses')}</small>
              <small className="gal-rt">{(g.ratings || 0) > 0 ? <><Star size={13} fill="currentColor" /> {g.rating} <span className="muted">({t(`${g.ratings} تقييم ممن استخدموه`, `${g.ratings} ratings from users`)})</span></> : <span className="muted">{t('لا تقييمات بعد', 'No ratings yet')}</span>}</small>
              <small className="gal-lic">{t('الترخيص', 'Licence')}: {lic(g.license)}</small>
              <div className="gal-act"><a className="btn btn-ghost sm" href={`${SITES_ORIGIN}/s/review/gallery/${g.id}`} target="_blank" rel="noopener">{t('معاينة', 'Preview')}</a>{g.can_rate && <button className="btn btn-ghost sm" onClick={() => setRate(rate?.id === g.id ? null : { id: g.id, stars: g.my_stars || 0, comment: '' })}>{g.my_stars ? t('عدّل تقييمك', 'Edit rating') : t('قيّمه', 'Rate it')}</button>}<button className="btn btn-mint sm" disabled={busy === g.id} onClick={() => use(g)}>{busy === g.id ? t('جارٍ…', 'Starting…') : (g.price || 0) > 0 && !g.owned ? (ask === g.id ? t(`أكّد الشراء بـ ${g.price} نجمة`, `Confirm: buy for ${g.price} stars`) : t(`اشترِ بـ ${g.price} نجمة`, `Buy for ${g.price} stars`)) : t('ابدأ منه', 'Use it')}</button></div>
              {rate?.id === g.id && (
                <div className="gal-rate">
                  <div role="radiogroup" aria-label={t('عدد النجوم', 'Stars')}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={rate.stars === n} className={n <= rate.stars ? 'on' : ''} onClick={() => setRate({ ...rate, stars: n })} aria-label={`${n}`}><Star size={20} fill={n <= rate.stars ? 'currentColor' : 'none'} /></button>)}</div>
                  <input className="input" maxLength={300} placeholder={t('ملاحظة لصاحب القالب (اختياري، لا تُنشر)', 'Note to the author (optional, not public)')} value={rate.comment} onChange={(e) => setRate({ ...rate, comment: e.target.value })} />
                  <button className="btn btn-primary sm" disabled={rate.stars < 1} onClick={saveRating}>{t('احفظ التقييم', 'Save rating')}</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
