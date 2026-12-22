import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Designer } from '@/components/designer';
import { areaOf } from '@/domain/geometry';
import { dictionary, fill, formatMoney, isLocale } from '@/i18n';
import { findDesign } from '@/server/designs';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[locale]/d/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params;
  const design = isLocale(locale) ? await findDesign(slug) : null;
  if (!design || !isLocale(locale)) return {};
  const t = dictionary(locale);
  const { cabin, quote } = design;
  const summary = fill(t.designer.summary, { area: areaOf(cabin), wood: t.options.wood.values[cabin.wood].toLowerCase() });
  return {
    title: t.meta.design,
    description: `${summary}, ${formatMoney(quote.total, locale)}`,
    openGraph: { images: [{ url: `/stills/wood-${cabin.wood}.webp`, width: 1600, height: 900 }] },
    robots: { index: false },
  };
}

export default async function SavedDesignPage({ params }: PageProps<'/[locale]/d/[slug]'>) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const design = await findDesign(slug);
  if (!design) notFound();
  const { designer, options, share, reserve, errors } = dictionary(locale);
  return <Designer t={{ designer, options, share, reserve, errors }} locale={locale} saved={{ slug, cabin: design.cabin, quote: design.quote }} />;
}
