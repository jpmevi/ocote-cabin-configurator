import { z } from 'zod';
import { INTERIORS, MODULES, ROOFS, WINDOWS, WOODS, type Cabin } from './cabin';

/** Checks a cabin that arrives in a request. Kept apart so the browser does not download the validator. */
export const cabinSchema = z.strictObject({
  modules: z.literal(MODULES),
  wood: z.enum(WOODS),
  windows: z.enum(WINDOWS),
  roof: z.enum(ROOFS),
  interior: z.enum(INTERIORS),
  deck: z.boolean(),
  stove: z.boolean(),
  solar: z.boolean(),
}) satisfies z.ZodType<Cabin>;
