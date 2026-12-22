import 'server-only';
import Stripe from 'stripe';
import { orderNumber } from '@/domain/orders';
import { env } from './env';
import { HttpError } from './http';
import { attachCheckout, expireOrder, recordDeposit } from './orders';
import type { Design, Order } from './schema';

let client: Stripe | undefined;
const stripe = () => (client ??= new Stripe(env().STRIPE_SECRET_KEY!, { maxNetworkRetries: 2, timeout: 10_000 }));

/** Without a Stripe test key the site still works, with a payment page that says it is simulated. */
export const paymentProvider = (): Order['provider'] => (env().STRIPE_SECRET_KEY ? 'stripe' : 'simulated');

const PRODUCT = { en: 'Reservation deposit', es: 'Depósito de reserva' } as const;

export async function startCheckout(order: Order, design: Design): Promise<string> {
  const base = `${env().APP_URL}/${order.locale}`;
  if (order.provider === 'simulated') return `${base}/pay/${order.token}`;
  try {
    const session = await stripe().checkout.sessions.create(
      {
        mode: 'payment',
        client_reference_id: order.id,
        customer_email: order.customerEmail,
        locale: order.locale as 'en' | 'es',
        line_items: [{
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: order.deposit,
            product_data: { name: `Ocote ${orderNumber(order.number)}: ${PRODUCT[order.locale as 'en' | 'es']}`, description: design.code },
          },
        }],
        metadata: { orderId: order.id },
        success_url: `${base}/order/${order.token}`,
        cancel_url: `${base}/d/${design.slug}`,
        expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
      },
      { idempotencyKey: `checkout-${order.id}` },
    );
    await attachCheckout(order.id, session.id);
    if (!session.url) throw new Error('Stripe returned no payment page');
    return session.url;
  } catch (error) {
    console.error('Could not open the payment page', error);
    throw new HttpError('payment_unavailable');
  }
}

export async function handleStripeWebhook(payload: string, signature: string | null) {
  const secret = env().STRIPE_WEBHOOK_SECRET;
  if (!env().STRIPE_SECRET_KEY || !secret || !signature) throw new HttpError('invalid');
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(payload, signature, secret);
  } catch {
    throw new HttpError('invalid');
  }
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const session = event.data.object;
    if (session.payment_status !== 'paid' || !session.metadata?.orderId) return;
    await recordDeposit({
      eventId: event.id,
      orderId: session.metadata.orderId,
      paymentId: String(session.payment_intent ?? session.id),
      amount: session.amount_total ?? 0,
      currency: session.currency ?? '',
    });
  } else if (event.type === 'checkout.session.expired') {
    const { metadata } = event.data.object;
    if (metadata?.orderId) await expireOrder(metadata.orderId);
  }
}
