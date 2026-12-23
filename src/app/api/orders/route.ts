import { z } from 'zod';
import { cabinSchema } from '@/domain/cabin-schema';
import { LOCALES } from '@/i18n';
import { findDesign, saveDesign } from '@/server/designs';
import { HttpError, assertSameOrigin, handle, limit, readJson } from '@/server/http';
import { createOrder } from '@/server/orders';
import { paymentProvider, startCheckout } from '@/server/payments';

const body = z.strictObject({
  /** Either a saved design, which keeps its price, or a cabin priced now. */
  design: z.union([z.strictObject({ slug: z.string().max(20) }), z.strictObject({ cabin: cabinSchema })]),
  name: z.string().trim().min(2).max(80),
  email: z.email().max(160),
  locale: z.enum(LOCALES),
});

export const POST = handle(async (request) => {
  assertSameOrigin(request);
  const { design: wanted, name, email, locale } = await readJson(request, body);
  await limit(request, 'order', 8, 600);
  const design = 'slug' in wanted ? await findDesign(wanted.slug) : await saveDesign(wanted.cabin);
  if (!design) throw new HttpError('not_found');
  const order = await createOrder(design, { name, email }, locale, paymentProvider());
  return Response.json({ url: await startCheckout(order, design) }, { status: 201 });
});
