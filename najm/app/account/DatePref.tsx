'use client';
import { useUI } from '@/components/providers';

/** A personal choice kept on this device: show the Hijri date beside the Gregorian one across Najm. */
export function DatePref() {
  const { t, hijri, setHijri, day } = useUI();
  return (
    <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <div>
        <b style={{ display: 'block' }}>{t('التاريخ الهجري', 'Hijri date')}</b>
        <small className="muted">{t('يظهر التاريخ الهجري بجانب الميلادي في الطلبات والبيانات والتقارير. مثال: ', 'Shows the Hijri date beside the Gregorian one in orders, data and reports. Example: ')}<span dir="auto">{day(new Date())}</span></small>
      </div>
      <button type="button" role="switch" aria-checked={hijri} className={'btn sm ' + (hijri ? 'btn-mint' : 'btn-ghost')} onClick={() => setHijri(!hijri)}>
        {hijri ? t('مفعّل', 'On') : t('متوقف', 'Off')}
      </button>
    </div>
  );
}
