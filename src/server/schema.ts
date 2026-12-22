import { boolean, index, integer, jsonb, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { Cabin } from '@/domain/cabin';
import type { Quote } from '@/domain/pricing';
import { ORDER_STATUSES } from '@/domain/orders';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const orderStatus = pgEnum('order_status', ORDER_STATUSES);

/** A saved cabin. The quote is stored with it, so a shared link keeps the price it was saved with. */
export const designs = pgTable('designs', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  code: text('code').notNull(),
  priceVersion: text('price_version').notNull(),
  cabin: jsonb('cabin').$type<Cabin>().notNull(),
  quote: jsonb('quote').$type<Quote>().notNull(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex('designs_code_version').on(t.code, t.priceVersion)]);

export const orders = pgTable('orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: serial('number').notNull().unique(),
  /** Unguessable. It is the only way to open an order without the panel. */
  token: text('token').notNull().unique(),
  designId: uuid('design_id').notNull().references(() => designs.id),
  customerName: text('customer_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  locale: text('locale').notNull(),
  status: orderStatus('status').notNull().default('awaiting_deposit'),
  total: integer('total').notNull(),
  deposit: integer('deposit').notNull(),
  provider: text('provider').$type<'stripe' | 'simulated'>().notNull(),
  checkoutId: text('checkout_id').unique(),
  paymentId: text('payment_id'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index('orders_status_created').on(t.status, t.createdAt)]);

export const orderEvents = pgTable('order_events', {
  id: serial('id').primaryKey(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  from: orderStatus('from_status'),
  to: orderStatus('to_status').notNull(),
  actor: text('actor').$type<'customer' | 'payment' | 'panel'>().notNull(),
  createdAt: createdAt(),
}, (t) => [index('order_events_order').on(t.orderId, t.createdAt)]);

/** Webhook deliveries already handled. Stripe may send the same event more than once. */
export const handledWebhooks = pgTable('handled_webhooks', {
  eventId: text('event_id').primaryKey(),
  createdAt: createdAt(),
});

export const rateLimits = pgTable('rate_limits', {
  key: text('key').notNull(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  hits: integer('hits').notNull().default(1),
}, (t) => [primaryKey({ columns: [t.key, t.windowStart] })]);

export type Design = typeof designs.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
