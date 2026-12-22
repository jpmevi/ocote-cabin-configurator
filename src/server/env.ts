import 'server-only';
import { z } from 'zod';
import { siteUrl } from '@/site-url';
import { sessionSecret } from './session-secret';

const optional = z.string().trim().optional().transform((value) => value || undefined);

const schema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is missing. Copy .env.example to .env.local.'),
  APP_URL: z.url().transform((url) => url.replace(/\/$/, '')),
  SESSION_SECRET: z.string('SESSION_SECRET is missing.').min(32, 'SESSION_SECRET needs at least 32 characters.'),
  ADMIN_PASSWORD_HASH: optional,
  DEMO_PANEL: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  STRIPE_SECRET_KEY: optional.refine((key) => !key || /^(sk|rk)_test_/.test(key), 'This is a demonstration: only Stripe test keys are accepted.'),
  STRIPE_WEBHOOK_SECRET: optional,
});

export type Env = z.output<typeof schema>;
let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const result = schema.safeParse({ ...process.env, APP_URL: siteUrl(), SESSION_SECRET: sessionSecret(process.env) });
  if (!result.success) {
    throw new Error(`Invalid environment:\n${result.error.issues.map((i) => `- ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  }
  if (result.data.STRIPE_SECRET_KEY && !result.data.STRIPE_WEBHOOK_SECRET) {
    throw new Error('STRIPE_WEBHOOK_SECRET is required when STRIPE_SECRET_KEY is set.');
  }
  cached = result.data;
  return cached;
}
