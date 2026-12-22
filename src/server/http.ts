import 'server-only';
import { createHmac } from 'node:crypto';
import { lt, sql } from 'drizzle-orm';
import type { ZodType } from 'zod';
import { db } from './db';
import { env } from './env';
import { rateLimits } from './schema';

export type ErrorCode = 'invalid' | 'not_found' | 'forbidden' | 'too_many' | 'conflict' | 'payment_unavailable' | 'server';

const STATUS: Record<ErrorCode, number> = {
  invalid: 400, forbidden: 403, not_found: 404, conflict: 409, too_many: 429, payment_unavailable: 502, server: 500,
};

/** An error that is safe to show. Anything else becomes a plain 500 with no details. */
export class HttpError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

export function handle<Context>(fn: (request: Request, context: Context) => Promise<Response>) {
  return async (request: Request, context: Context) => {
    try {
      return await fn(request, context);
    } catch (error) {
      if (error instanceof HttpError) return Response.json({ error: error.code }, { status: STATUS[error.code] });
      console.error('Unhandled request error', error);
      return Response.json({ error: 'server' satisfies ErrorCode }, { status: 500 });
    }
  };
}

/** Browsers always send Origin on these requests, so a form on another site is refused. */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const own = [new URL(env().APP_URL).origin, `${new URL(request.url).protocol}//${request.headers.get('host')}`];
  if (!origin || !own.includes(origin)) throw new HttpError('forbidden');
}

const MAX_BODY = 8 * 1024;

export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new HttpError('invalid');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) throw new HttpError('invalid');
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError('invalid');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new HttpError('invalid');
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new HttpError('invalid');
  return parsed.data;
}

/** Fixed window counter in PostgreSQL, so it also holds when several instances run. */
export async function limit(request: Request, action: string, max: number, windowSeconds: number) {
  const address = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  // Only a keyed hash is stored, never the address.
  const key = `${action}:${createHmac('sha256', env().SESSION_SECRET).update(address).digest('hex').slice(0, 32)}`;
  const windowStart = new Date(Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000);
  const [row] = await db()
    .insert(rateLimits)
    .values({ key, windowStart })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { hits: sql`${rateLimits.hits} + 1` } })
    .returning({ hits: rateLimits.hits });
  if (Math.random() < 0.02) await db().delete(rateLimits).where(lt(rateLimits.windowStart, new Date(Date.now() - 86_400_000)));
  if (row.hits > max) throw new HttpError('too_many');
}
