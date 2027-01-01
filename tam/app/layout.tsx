import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/lib/ctx';

export const metadata: Metadata = {
  title: 'تم Tam | كل الحرفيين في مكان واحد',
  description: 'صوّر المشكلة، حدد سعرك، واستقبل عروض حرفيين موثّقين حواليك. سباكة، كهرباء، نجارة، تكييف، رخام، ميكانيكا وأكتر في القاهرة والجيزة.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
  appleWebApp: { capable: true, title: 'تم', statusBarStyle: 'default' },
  openGraph: { title: 'تم Tam', description: 'أي صنعة، أي مشكلة… تم.', type: 'website' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#F6F3EC' }, { media: '(prefers-color-scheme: dark)', color: '#0B0D11' }] };

const boot = `try{var l=localStorage.getItem('tam_lang')||'ar',d=localStorage.getItem('tam_dark');var h=document.documentElement;h.lang=l;h.dir=l==='ar'?'rtl':'ltr';h.dataset.theme=(d?d==='1':matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch(e){}`;

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter+Tight:wght@400;500;600;700;800&display=swap" />
      </head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
