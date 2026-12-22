import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Designer } from '@/components/designer';
import { dictionary, isLocale } from '@/i18n';

export async function generateMetadata({ params }: PageProps<'/[locale]/design'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: dictionary(locale).meta.design, alternates: { canonical: `/${locale}/design`, languages: { en: '/en/design', es: '/es/design' } } };
}

export default async function DesignPage({ params }: PageProps<'/[locale]/design'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { designer, options, share, reserve, errors } = dictionary(locale);
  return <Designer t={{ designer, options, share, reserve, errors }} locale={locale} />;
}
