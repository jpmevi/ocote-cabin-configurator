import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import { LOCALES, dictionary, isLocale } from '@/i18n';
import { siteUrl } from '@/site-url';
import '@/styles/globals.css';

const title = localFont({ src: '../../fonts/bricolage-grotesque-latin-wght-normal.woff2', variable: '--font-title', weight: '200 800' });
const text = localFont({ src: '../../fonts/public-sans-latin-wght-normal.woff2', variable: '--font-text', weight: '100 900' });

export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));

export async function generateMetadata({ params }: LayoutProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = dictionary(locale);
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: t.meta.title, template: '%s | Ocote' },
    description: t.meta.description,
    openGraph: { siteName: 'Ocote', locale: locale === 'es' ? 'es_GT' : 'en_US', type: 'website', images: [{ url: '/stills/share.jpg', width: 1200, height: 630, alt: t.hero.alt }] },
    twitter: { card: 'summary_large_image' },
  };
}

export const viewport: Viewport = { themeColor: '#dbe8ea', viewportFit: 'cover' };

export default async function RootLayout({ children, params }: LayoutProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <html lang={locale} className={`${title.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
