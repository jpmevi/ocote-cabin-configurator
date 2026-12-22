import 'server-only';
import { and, eq } from 'drizzle-orm';
import { customAlphabet } from 'nanoid';
import { encodeCabin, type Cabin } from '@/domain/cabin';
import { quoteFor } from '@/domain/pricing';
import { db } from './db';
import { designs, type Design } from './schema';

// No vowels or look-alike characters: links stay easy to read and never spell a word.
const newSlug = customAlphabet('23456789bcdfghjkmnpqrstvwxyz', 9);
export const isSlug = (value: string) => /^[2-9b-z]{9}$/.test(value);

/** Saves a cabin with a price worked out here, never one sent by the browser. */
export async function saveDesign(cabin: Cabin): Promise<Design> {
  const code = encodeCabin(cabin);
  const quote = quoteFor(cabin);
  const [created] = await db()
    .insert(designs)
    .values({ slug: newSlug(), code, priceVersion: quote.version, cabin, quote })
    .onConflictDoNothing({ target: [designs.code, designs.priceVersion] })
    .returning();
  if (created) return created;
  const [existing] = await db()
    .select()
    .from(designs)
    .where(and(eq(designs.code, code), eq(designs.priceVersion, quote.version)));
  return existing;
}

export async function findDesign(slug: string): Promise<Design | null> {
  if (!isSlug(slug)) return null;
  const [design] = await db().select().from(designs).where(eq(designs.slug, slug));
  return design ?? null;
}
