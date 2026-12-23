import { z } from 'zod';
import { cabinSchema } from '@/domain/cabin-schema';
import { saveDesign } from '@/server/designs';
import { assertSameOrigin, handle, limit, readJson } from '@/server/http';

const body = z.strictObject({ cabin: cabinSchema });

export const POST = handle(async (request) => {
  assertSameOrigin(request);
  const { cabin } = await readJson(request, body);
  await limit(request, 'save-design', 40, 600);
  const design = await saveDesign(cabin);
  return Response.json({ slug: design.slug, total: design.quote.total }, { status: 201 });
});
