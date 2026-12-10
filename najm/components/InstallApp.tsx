'use client';
import { useEffect, useState } from 'react';
import { useUI } from './providers';

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
/** "Install the app" link: shown only when the browser can install Najm, or on iPhone with the manual steps. */
export function InstallApp() {
  const { t } = useUI();
  const [ev, setEv] = useState<Prompt | null>(null);
  const [ios, setIos] = useState(false);
  const [tip, setTip] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return;
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const on = (e: Event) => { e.preventDefault(); setEv(e as Prompt); };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  if (!ev && !ios) return null;
  return (
    <>
      <a href="#" onClick={async (e) => { e.preventDefault(); if (ev) { await ev.prompt(); setEv(null); } else setTip((x) => !x); }}>{t('تثبيت نجم كتطبيق', 'Install Najm as an app')}</a>
      {tip && <small style={{ display: 'block', opacity: .75, lineHeight: 1.7 }}>{t('في Safari: اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».', 'In Safari: tap Share, then “Add to Home Screen”.')}</small>}
    </>
  );
}
