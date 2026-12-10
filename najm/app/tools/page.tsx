import type { Metadata } from 'next';
import { ToolsApp } from '@/components/ToolsApp';

export const metadata: Metadata = {
  title: 'أدوات مجانية لنشاطك | نجم',
  description: 'منشئ فواتير، مولّد رمز QR، ضغط الصور وألوان الشعار. أدوات مجانية تعمل داخل المتصفح بلا حساب.',
  alternates: { canonical: '/tools' },
};
export default function Page() { return <ToolsApp />; }
