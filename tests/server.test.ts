import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { eq, sql } from 'drizzle-orm';
import { Pool } from 'pg';
import { PDFDocument } from 'pdf-lib';
import Stripe from 'stripe';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CABIN } from '@/domain/cabin';
import { dictionary } from '@/i18n';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://ocote:ocote@localhost:5432/ocote_test';
process.env.APP_URL = 'http://localhost:3000';
process.env.SESSION_SECRET = 'test-secret-with-at-least-32-characters';
process.env.STRIPE_SECRET_KEY = 'sk_test_not_a_real_key';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';

const { db } = await import('@/server/db');
const { saveDesign, findDesign } = await import('@/server/designs');
const { createOrder, expireOrder, listOrders, moveOrder, recordDeposit } = await import('@/server/orders');
const { quotePdf } = await import('@/server/quote-pdf');
const { orders, orderEvents } = await import('@/server/schema');
const designsRoute = await import('@/app/api/designs/route');
const ordersRoute = await import('@/app/api/orders/route');
const webhookRoute = await import('@/app/api/stripe/webhook/route');

const customer = { name: 'Ana Test', email: 'ana@example.com' };
const context = undefined as never;
const request = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', host: 'localhost:3000', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const statusOf = async (id: string) => (await db().select().from(orders).where(eq(orders.id, id)))[0].status;

beforeAll(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  await pool.end();
});
beforeEach(() => db().execute(sql`truncate designs, orders, order_events, handled_webhooks, rate_limits restart identity cascade`));

describe('saving a design', () => {
  it('gives the same cabin the same link, even when saved twice at once', async () => {
    const [a, b] = await Promise.all([saveDesign(DEFAULT_CABIN), saveDesign(DEFAULT_CABIN)]);
    expect(a.slug).toBe(b.slug);
    expect((await findDesign(a.slug))?.quote.total).toBe(63_860_00);
    expect(await findDesign("' or 1=1 --")).toBeNull();
  });

  it('refuses another site, unknown fields and a price from the browser', async () => {
    expect((await designsRoute.POST(request('/api/designs', { cabin: DEFAULT_CABIN }), context)).status).toBe(201);
    expect((await designsRoute.POST(request('/api/designs', { cabin: DEFAULT_CABIN }, { origin: 'https://evil.example' }), context)).status).toBe(403);
    expect((await designsRoute.POST(request('/api/designs', { cabin: DEFAULT_CABIN, total: 1 }), context)).status).toBe(400);
    expect((await designsRoute.POST(request('/api/designs', '{'), context)).status).toBe(400);
    expect((await designsRoute.POST(request('/api/designs', 'x'.repeat(9000)), context)).status).toBe(400);
  });

  it('limits orders from one address', async () => {
    const send = () => ordersRoute.POST(request('/api/orders', { design: { slug: 'bcdfghjkm' }, ...customer, locale: 'en' }), context);
    const results = [];
    for (let i = 0; i < 9; i++) results.push((await send()).status);
    expect(results.slice(0, 8)).toEqual(Array(8).fill(404));
    expect(results[8]).toBe(429);
  });
});

describe('deposits', () => {
  const signed = (id: string, orderId: string, amount = 500_00, type = 'checkout.session.completed') => {
    const payload = JSON.stringify({
      id, object: 'event', type,
      data: { object: { id: 'cs_test_1', object: 'checkout.session', payment_status: 'paid', amount_total: amount, currency: 'usd', payment_intent: 'pi_1', metadata: { orderId } } },
    });
    const header = new Stripe('sk_test_x').webhooks.generateTestHeaderString({ payload, secret: 'whsec_test' });
    return webhookRoute.POST(request('/api/stripe/webhook', payload, { 'stripe-signature': header }), context);
  };
  const newOrder = async () => createOrder(await saveDesign(DEFAULT_CABIN), customer, 'en', 'stripe');

  it('marks an order as paid once, however many times Stripe calls', async () => {
    const order = await newOrder();
    const answers = await Promise.all([signed('evt_1', order.id), signed('evt_1', order.id), signed('evt_2', order.id)]);
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await statusOf(order.id)).toBe('deposit_paid');
    const events = await db().select().from(orderEvents).where(eq(orderEvents.orderId, order.id));
    expect(events.map((e) => e.to).sort()).toEqual(['awaiting_deposit', 'deposit_paid']);
  });

  it('ignores a wrong amount and refuses a bad signature', async () => {
    const order = await newOrder();
    await signed('evt_3', order.id, 1_00);
    expect(await statusOf(order.id)).toBe('awaiting_deposit');
    const forged = await webhookRoute.POST(request('/api/stripe/webhook', '{}', { 'stripe-signature': 't=1,v1=00' }), context);
    expect(forged.status).toBe(400);
  });

  it('does not cancel a paid order when an old payment page expires', async () => {
    const order = await newOrder();
    await recordDeposit({ orderId: order.id, paymentId: 'pi', amount: 500_00, currency: 'usd' });
    await expireOrder(order.id);
    expect(await statusOf(order.id)).toBe('deposit_paid');
  });

  it('lets only one of two people move the same order', async () => {
    const order = await newOrder();
    await recordDeposit({ orderId: order.id, paymentId: 'pi', amount: 500_00, currency: 'usd' });
    const results = await Promise.allSettled([moveOrder(order.id, 'deposit_paid', 'in_production'), moveOrder(order.id, 'deposit_paid', 'cancelled')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('keeps real orders out of the sample panel', async () => {
    await newOrder();
    expect((await listOrders({ page: 1, samplesOnly: true })).rows).toHaveLength(0);
    expect((await listOrders({ page: 1, samplesOnly: false })).rows).toHaveLength(1);
  });
});

it('writes a one-page quote in both languages', async () => {
  const design = await saveDesign({ ...DEFAULT_CABIN, modules: 4, roof: 'green', solar: true });
  for (const locale of ['en', 'es'] as const) {
    const pdf = await PDFDocument.load(await quotePdf(design, dictionary(locale), locale, 'http://localhost:3000/en/d/x'));
    expect(pdf.getPageCount()).toBe(1);
  }
});
