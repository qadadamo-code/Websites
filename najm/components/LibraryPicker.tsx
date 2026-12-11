'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, X } from 'lucide-react';
import { listAssets, type Asset, type AssetKind } from '@/lib/library';
import '@/components/library.css';

/** A window over the owner's library to pick an image, logo or file for this project. */
export function LibraryPicker({ kinds, onPick, onClose, t }: { kinds: AssetKind[]; onPick: (a: Asset) => void; onClose: () => void; t: (a: string, b: string) => string }) {
  const [list, setList] = useState<Asset[] | null>(null); const [off, setOff] = useState(false);
  const [f, setF] = useState<AssetKind | 'all'>('all');
  const want = kinds.join(',');
  useEffect(() => { listAssets(want.split(',') as AssetKind[]).then((x) => { if (x === null) setOff(true); setList(x || []); }); }, [want]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const shown = (list || []).filter((a) => f === 'all' || a.kind === f);
  const NAMES: Record<AssetKind, [string, string]> = { image: ['الصور', 'Images'], logo: ['الشعارات', 'Logos'], file: ['الملفات', 'Files'], block: ['الأقسام', 'Sections'] };
  return (
    <div className="lib-ov" role="dialog" aria-modal="true" aria-label={t('المكتبة', 'Library')} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib-box">
        <div className="lib-head"><b>{t('من مكتبتك', 'From your library')}</b><button className="chip" onClick={onClose} aria-label={t('إغلاق', 'Close')}><X size={15} /></button></div>
        {kinds.length > 1 && <div className="lib-tabs">{(['all', ...kinds] as const).map((k) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{k === 'all' ? t('الكل', 'All') : t(...NAMES[k])}</button>)}</div>}
        {list === null ? <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p>
          : off ? <p className="muted">{t('المكتبة غير متاحة الآن.', 'The library is not available right now.')}</p>
          : shown.length === 0 ? <p className="muted">{t('لا يوجد شيء هنا بعد. كل صورة أو ملف ترفعه في أي مشروع يُحفظ في مكتبتك تلقائياً.', 'Nothing here yet. Every image or file you upload in any project is kept in your library.')}</p>
          : <div className="lib-grid">{shown.map((a) => (
            <button key={a.id} className="lib-item" onClick={() => onPick(a)} title={a.name}>
              {a.url && (a.kind === 'image' || a.kind === 'logo') ? <img src={a.url} alt="" loading="lazy" /> : <span className="lib-file"><FileText size={22} /></span>}
              <small dir="auto">{a.name}</small>
            </button>))}</div>}
        <Link href="/library" className="lib-manage" target="_blank">{t('إدارة المكتبة', 'Manage the library')}</Link>
      </div>
    </div>
  );
}
