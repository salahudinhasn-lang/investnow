import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import './globals.css';
import { LocaleProvider } from '@/components/LocaleProvider';
import { LANGUAGE_COOKIE, isLang, type Lang } from '@/lib/i18n';

export const metadata: Metadata = {
  title: {
    default: 'InvestNow | Crowdfunding, valuation and credit rating',
    template: '%s',
  },
  description:
    'InvestNow: an equity crowdfunding platform for companies across stages and sectors, with financial valuation, credit rating, document verification and a decision report that explains the outcome.',
  applicationName: 'InvestNow',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const raw = jar.get(LANGUAGE_COOKIE)?.value;
  const lang: Lang = isLang(raw) ? raw : 'ar';
  const dir = lang === 'en' ? 'ltr' : 'rtl';

  return (
    <html lang={lang} dir={dir}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=IBM+Plex+Sans:wght@400;600;700&family=Tajawal:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen text-slate-800">
        <LocaleProvider lang={lang}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
