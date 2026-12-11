'use client';
import { useMemo, useState } from 'react';
import { Search, X, ChevronDown, ChevronUp } from 'lucide-react';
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

/** Field of business (searchable), accent colour and light or dark look, under the home page composer. */
export function CategoryPicker({ look, onLook, onPick }: { look: Look; onLook: (l: Look) => void; onPick: (c: Category) => void }) {
  const { t } = useUI();
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const found = useMemo(() => searchCategories(q), [q]);
  const chosen = CATEGORIES.find((x) => x.id === look.cat);
  const quick = q ? found : POPULAR.map((id) => CATEGORIES.find((c) => c.id === id)!).filter(Boolean);

  function pick(c: Category) {
    const on = look.cat === c.id;
    onLook({ ...look, cat: on ? '' : c.id, ac: on ? look.ac : look.ac || c.ac });
    if (!on) onPick(c);
  }
  const chip = (c: Category) => (
    <button key={c.id} type="button" className={'cg-chip' + (look.cat === c.id ? ' on' : '')} aria-pressed={look.cat === c.id} onClick={() => pick(c)}>
      <IconByName name={c.icon} size={15} />{t(c.ar, c.en)}
    </button>
  );

  return (
    <div className="cg a4">
      <div className="cg-top">
        <label className="cg-search">
          <Search size={15} aria-hidden="true" />
          <input type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(`ابحث عن مجال نشاطك (${CATEGORIES.length} مجالاً)`, `Find your field (${CATEGORIES.length} fields)`)} aria-label={t('بحث في المجالات', 'Search fields')} />
          {q && <button type="button" onClick={() => setQ('')} aria-label={t('مسح', 'Clear')}><X size={14} /></button>}
        </label>
        {chosen && <span className="cg-sel"><IconByName name={chosen.icon} size={14} />{t(chosen.ar, chosen.en)}<button type="button" onClick={() => onLook({ ...look, cat: '' })} aria-label={t('إلغاء المجال', 'Clear field')}><X size={13} /></button></span>}
      </div>

      {!all && <div className="cg-chips">{quick.length ? quick.map(chip) : <span className="cg-none">{t('لا يوجد مجال بهذا الاسم، صِف نشاطك في المربع أعلاه.', 'No field by that name; describe your business above.')}</span>}
        {!q && <button type="button" className="cg-more" onClick={() => setAll(true)}>{t('كل المجالات', 'All fields')}<ChevronDown size={14} /></button>}</div>}
      {all && (
        <div className="cg-all">
          {CAT_GROUPS.map(([g, ar, en]) => { const items = found.filter((c) => c.group === g); return items.length ? (
            <div key={g} className="cg-grp"><small>{t(ar, en)}</small><div className="cg-chips">{items.map(chip)}</div></div>) : null; })}
          <button type="button" className="cg-more" onClick={() => setAll(false)}>{t('إخفاء', 'Hide')}<ChevronUp size={14} /></button>
        </div>
      )}

      <div className="cg-opts">
        <div className="cg-acc" role="radiogroup" aria-label={t('اللون المميز', 'Accent colour')}>
          <small>{t('اللون المميز', 'Accent')}</small>
          <button type="button" className={'acc-dot none' + (!look.ac ? ' on' : '')} role="radio" aria-checked={!look.ac} title={t('يختاره نجم', 'Najm chooses')} onClick={() => onLook({ ...look, ac: '' })} />
          {ACCENTS.map((c) => <button type="button" key={c} className={'acc-dot' + (look.ac === c ? ' on' : '')} role="radio" aria-checked={look.ac === c} style={{ background: c }} title={c} onClick={() => onLook({ ...look, ac: c })} />)}
          <input className="acc-pick" type="color" value={look.ac || '#5B2EFF'} onChange={(e) => onLook({ ...look, ac: e.target.value })} aria-label={t('لون آخر', 'Another colour')} />
        </div>
        <div className="cg-theme" role="radiogroup" aria-label={t('الطابع', 'Look')}>
          <small>{t('الطابع', 'Look')}</small>
          {([['', 'تلقائي', 'Auto'], ['light', 'فاتح', 'Light'], ['dark', 'داكن', 'Dark']] as const).map(([v, ar, en]) => <button type="button" key={v || 'auto'} role="radio" aria-checked={look.theme === v} className={look.theme === v ? 'on' : ''} onClick={() => onLook({ ...look, theme: v })}>{t(ar, en)}</button>)}
        </div>
      </div>
    </div>
  );
}
