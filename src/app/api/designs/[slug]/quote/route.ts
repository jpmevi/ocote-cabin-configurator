import { dictionary, isLocale } from '@/i18n';
import { findDesign } from '@/server/designs';
import { env } from '@/server/env';
import { HttpError, handle, limit } from '@/server/http';
import { quotePdf } from '@/server/quote-pdf';

export const GET = handle<{ params: Promise<{ slug: string }> }>(async (request, { params }) => {
  await limit(request, 'quote', 40, 600);
  const design = await findDesign((await params).slug);
  if (!design) throw new HttpError('not_found');
  const wanted = new URL(request.url).searchParams.get('locale') ?? 'en';
  const locale = isLocale(wanted) ? wanted : 'en';
  const pdf = await quotePdf(design, dictionary(locale), locale, `${env().APP_URL}/${locale}/d/${design.slug}`);
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="ocote-${design.slug}.pdf"`,
      // A saved design never changes, so its quote can be cached for good.
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
});
