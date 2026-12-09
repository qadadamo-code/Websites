import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { SupportChat } from '@/components/SupportChat';
export const metadata: Metadata = {
  title: 'najm نجم | ابنِ موقعك ومشروعك بكلمة',
  description: 'نجم من بلانت كرييتيف ماركتينج: اكتب فكرتك بجملة وحدة، ونجم يبني موقعك أو متجرك أو منيو مطعمك وينشره فوراً. دفع بانستاباي وفودافون كاش ودعم حقيقي على الواتساب.',
  icons: { icon: '/icon.svg' },
};
export const viewport: Viewport = { themeColor: '#1A0B3D', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="night" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter+Tight:wght@400;500;600&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: `try{var l=localStorage.getItem('najm-lang')||'ar',t=localStorage.getItem('najm-theme')||'night';document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';document.documentElement.dataset.theme=t}catch(e){}` }} />
      </head>
      <body><Providers>{children}<SupportChat /></Providers></body>
    </html>
  );
}
