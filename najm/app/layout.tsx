import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { SupportChat } from '@/components/SupportChat';
import { VoiceCall } from '@/components/VoiceCall';
import { OnboardGate } from '@/components/OnboardGate';
import { NajmDock } from '@/components/NajmDock';
import { NativeBridge } from '@/components/NativeBridge';
import { Tips } from '@/components/Tips';
export const metadata: Metadata = {
  title: 'نجم | منصة بناء المواقع والأنظمة بالذكاء الاصطناعي',
  description: 'نجم منصة من بلانت كرييتيف ماركتينج تبني المواقع والمتاجر وقوائم المطاعم والأنظمة من وصف مكتوب أو صوتي، وتنشرها مباشرة.',
  icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
  appleWebApp: { capable: true, title: 'نجم', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { themeColor: '#1A0B3D', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="day" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter+Tight:wght@400;500;600&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: `try{var l=localStorage.getItem('najm-lang')||'ar',t=localStorage.getItem('najm-theme')||'day';document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';document.documentElement.dataset.theme=t;if(sessionStorage.getItem('najm-splash'))document.documentElement.classList.add('no-splash');else{sessionStorage.setItem('najm-splash','1');setTimeout(function(){document.documentElement.classList.add('no-splash')},2400)}}catch(e){}` }} />
      </head>
      <body><Providers>{children}<OnboardGate /><SupportChat /><VoiceCall /><NajmDock /><NativeBridge /><Tips /></Providers></body>
    </html>
  );
}
