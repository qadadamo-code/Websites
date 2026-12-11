'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, ChevronLeft, ChevronRight, Check, LayoutGrid, Palette, SunMoon } from 'lucide-react';
import { useUI } from './providers';
import { CATEGORIES, CAT_GROUPS, ACCENTS, searchCategories, type Category } from '@/lib/categories';
import { IconByName } from './IconByName';

export type Look = { cat: string; ac: string; theme: '' | 'light' | 'dark' };

/** What the chosen options add to the client's request, so the builder follows them. */
export function lookLine(l: Look, lang: string) {
  const c = CATEGORIES.find((x) => x.id === l.cat);
  const parts = [
    c ? (lang === 'ar' ? `مجال النشاط: ${c.ar}` : `Field: ${c.en}`) : '',
    l.ac ? (lang === 'ar' ? `اللون المميز للهوية: ${l.ac}` : `Brand accent colour: ${l.ac}`) : '',
    l.theme ? (lang === 'ar' ? `الطابع: ${l.theme === 'dark' ? 'داكن' : 'فاتح'}` : `Look: ${l.theme}`) : '',
  ].filter(Boolean);
  return parts.length ? parts.join('، ') + '.' : '';
}

const POPULAR = ['restaurant', 'cafe', 'fashion', 'perfume', 'clinic', 'dental', 'salon', 'gym', 'realestate', 'courses', 'travel', 'agency'];
const THEMES = [['', 'تلقائي', 'Auto'], ['light', 'فاتح', 'Light'], ['dark', 'داكن', 'Dark']] as const;

/** Field of business, accent colour and light or dark look under the home page composer, as one settings card.
 *  The field opens a sheet (a bottom sheet on phones) with search and the fields grouped like a settings list. */
export function CategoryPicker({ look, onLook, onPick }: { look: Look; onLook: (l: Look) => void; onPick: (c: Category) => void }) {
  const { t, lang } = useUI();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const found = useMemo(() => searchCategories(q), [q]);
  const chosen = CATEGORIES.find((x) => x.id === look.cat);
  const popular = POPULAR.map((id) => CATEGORIES.find((c) => c.id === id)!).filter(Boolean);
  const searchRef = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const Chevron = lang === 'ar' ? ChevronLeft : ChevronRight;
  const themeIdx = Math.max(0, THEMES.findIndex(([v]) => v === look.theme));

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const tm = setTimeout(() => searchRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; clearTimeout(tm); window.removeEventListener('keydown', onKey); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function close() { setOpen(false); setQ(''); setTimeout(() => opener.current?.focus(), 0); }
  function pick(c: Category) {
    const on = look.cat === c.id;
    onLook({ ...look, cat: on ? '' : c.id, ac: on ? look.ac : look.ac || c.ac });
    if (!on) onPick(c);
    close();
  }
  const opt = (c: Category) => (
    <button key={c.id} type="button" className={'lk-opt' + (look.cat === c.id ? ' on' : '')} aria-pressed={look.cat === c.id} onClick={() => pick(c)}>
      <span className="lk-tile" style={{ ['--tc' as string]: c.ac }}><IconByName name={c.icon} size={16} /></span>
      <span className="lk-opt-t">{t(c.ar, c.en)}</span>
      {look.cat === c.id && <Check size={17} strokeWidth={2.4} className="lk-ok" />}
    </button>
  );

  return (
    <div className="lk a4">
      <div className="lk-row lk-btn">
        <button ref={opener} type="button" className="lk-hit" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <span className="lk-tile" style={{ ['--tc' as string]: chosen?.ac || '#5B2EFF' }}>{chosen ? <IconByName name={chosen.icon} size={16} /> : <LayoutGrid size={16} />}</span>
          <span className="lk-t"><b>{t('مجال النشاط', 'Field of business')}</b><small>{chosen ? t(chosen.ar, chosen.en) : t(`اختر من ${CATEGORIES.length} مجالاً`, `Pick from ${CATEGORIES.length} fields`)}</small></span>
          <Chevron size={18} className="lk-chev" aria-hidden="true" />
        </button>
        {chosen && <button type="button" className="lk-clear" onClick={() => onLook({ ...look, cat: '' })} aria-label={t('إلغاء المجال', 'Clear field')}><X size={13} /></button>}
      </div>

      <div className="lk-row lk-wrap">
        <span className="lk-tile" style={{ ['--tc' as string]: look.ac || '#5B2EFF' }}><Palette size={16} /></span>
        <span className="lk-t"><b>{t('اللون المميز', 'Accent colour')}</b><small dir="auto">{look.ac ? look.ac.toUpperCase() : t('يختاره نجم', 'Najm chooses')}</small></span>
        <div className="lk-sw" role="radiogroup" aria-label={t('اللون المميز', 'Accent colour')}>
          <button type="button" className={'lk-dot auto' + (!look.ac ? ' on' : '')} role="radio" aria-checked={!look.ac} aria-label={t('يختاره نجم', 'Najm chooses')} onClick={() => onLook({ ...look, ac: '' })} />
          {ACCENTS.map((c) => <button type="button" key={c} className={'lk-dot' + (look.ac === c ? ' on' : '')} role="radio" aria-checked={look.ac === c} aria-label={c} style={{ background: c }} onClick={() => onLook({ ...look, ac: c })} />)}
          <label className="lk-dot custom" title={t('لون آخر', 'Another colour')}>
            <input type="color" value={look.ac || '#5B2EFF'} onChange={(e) => onLook({ ...look, ac: e.target.value })} aria-label={t('لون آخر', 'Another colour')} />
          </label>
        </div>
      </div>

      <div className="lk-row">
        <span className="lk-tile" style={{ ['--tc' as string]: '#1A0B3D' }}><SunMoon size={16} /></span>
        <span className="lk-t"><b>{t('الطابع', 'Look')}</b></span>
        <div className="lk-seg" role="radiogroup" aria-label={t('الطابع', 'Look')} style={{ ['--i' as string]: themeIdx, ['--n' as string]: THEMES.length }}>
          <span className="lk-pill" aria-hidden="true" />
          {THEMES.map(([v, ar, en]) => <button type="button" key={v || 'auto'} role="radio" aria-checked={look.theme === v} className={look.theme === v ? 'on' : ''} onClick={() => onLook({ ...look, theme: v })}>{t(ar, en)}</button>)}
        </div>
      </div>

      {open && createPortal(
        <div className="lk-scrim">
          <button type="button" className="lk-scrim-bg" tabIndex={-1} aria-label={t('إغلاق', 'Close')} onClick={close} />
          <div className="lk-sheet" role="dialog" aria-modal="true" aria-label={t('مجال النشاط', 'Field of business')}>
            <div className="lk-grab" aria-hidden="true" />
            <div className="lk-sh-head">
              <b>{t('مجال النشاط', 'Field of business')}</b>
              <button type="button" className="lk-done" onClick={close}>{t('تم', 'Done')}</button>
            </div>
            <label className="lk-search">
              <Search size={15} aria-hidden="true" />
              <input ref={searchRef} type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث: مطعم، عيادة، عطور…', 'Search: restaurant, clinic, perfume…')} aria-label={t('بحث في المجالات', 'Search fields')} />
              {q && <button type="button" onClick={() => setQ('')} aria-label={t('مسح', 'Clear')}><X size={14} /></button>}
            </label>
            <div className="lk-list">
              {!q && <section><small>{t('الأكثر طلباً', 'Popular')}</small><div className="lk-group">{popular.map(opt)}</div></section>}
              {CAT_GROUPS.map(([g, ar, en]) => { const items = found.filter((c) => c.group === g); return items.length ? (
                <section key={g}><small>{t(ar, en)}</small><div className="lk-group">{items.map(opt)}</div></section>) : null; })}
              {q && !found.length && <p className="lk-none">{t('لا يوجد مجال بهذا الاسم. صِف نشاطك في المربع أعلاه وسيفهمه نجم.', 'No field by that name. Describe your business in the box above and Najm will understand.')}</p>}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
