import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'فِنومي | تقييم الشركات والتصنيف الائتماني',
    template: '%s',
  },
  description: 'منصة سعودية لتقييم الشركات الخاصة وتصنيفها الائتماني: أداة تقييم مالي بستة أساليب عالمية ومعطيات خليجية، ولوحة قرار تشرح السبب.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Tajawal:wght@400;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen text-slate-800">{children}</body>
    </html>
  );
}
