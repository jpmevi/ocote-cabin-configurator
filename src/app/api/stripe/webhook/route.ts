import { handle } from '@/server/http';
import { handleStripeWebhook } from '@/server/payments';

/** The signature is checked against the raw body, so it must not be parsed first. */
export const POST = handle(async (request) => {
  await handleStripeWebhook(await request.text(), request.headers.get('stripe-signature'));
  return Response.json({ received: true });
});
