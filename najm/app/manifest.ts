import type { MetadataRoute } from 'next';

/** Makes Najm installable as an app on phones and desktops (Add to Home Screen / Install). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'نجم | بناء المواقع والأنظمة بالذكاء الاصطناعي',
    short_name: 'نجم',
    description: 'ابنِ موقعك أو متجرك أو نظام إدارتك من وصف مكتوب أو صوتي.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    dir: 'rtl',
    lang: 'ar',
    background_color: '#1A0B3D',
    theme_color: '#1A0B3D',
    icons: [
      { src: '/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'مشروع جديد', url: '/new' },
      { name: 'مشاريعي', url: '/dashboard' },
    ],
  };
}
