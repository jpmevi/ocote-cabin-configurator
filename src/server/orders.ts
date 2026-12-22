import 'server-only';
import { and, count, desc, eq, inArray, sql, sum } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { ORDER_STATUSES, canMove, type OrderStatus } from '@/domain/orders';
import { db } from './db';
import { HttpError } from './http';
import { designs, handledWebhooks, orderEvents, orders, type Design, type Order } from './schema';

export interface Customer {
  name: string;
  email: string;
}

export async function createOrder(design: Design, customer: Customer, locale: string, provider: Order['provider']) {
  return db().transaction(async (tx) => {
    const [order] = await tx
      .insert(orders)
      .values({
        token: nanoid(32),
        designId: design.id,
        customerName: customer.name,
        customerEmail: customer.email,
        locale,
        provider,
        total: design.quote.total,
        deposit: design.quote.deposit,
      })
      .returning();
    await tx.insert(orderEvents).values({ orderId: order.id, to: 'awaiting_deposit', actor: 'customer' });
    return order;
  });
}

export const attachCheckout = (orderId: string, checkoutId: string) =>
  db().update(orders).set({ checkoutId }).where(eq(orders.id, orderId));

export async function findOrderByToken(token: string) {
  if (!/^[\w-]{32}$/.test(token)) return null;
  const [row] = await db().select().from(orders).innerJoin(designs, eq(orders.designId, designs.id)).where(eq(orders.token, token));
  return row ? { order: row.orders, design: row.designs } : null;
}

type Payment = { orderId: string; paymentId: string; amount: number; currency: string; eventId?: string };

/**
 * Marks a deposit as paid exactly once.
 * The webhook id and the status change share a transaction: both happen or neither does.
 */
export async function recordDeposit({ orderId, paymentId, amount, currency, eventId }: Payment): Promise<'paid' | 'ignored'> {
  return db().transaction(async (tx) => {
    if (eventId) {
      const fresh = await tx.insert(handledWebhooks).values({ eventId }).onConflictDoNothing().returning();
      if (!fresh.length) return 'ignored';
    }
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
    if (!order || order.status !== 'awaiting_deposit') return 'ignored';
    if (order.deposit !== amount || currency !== 'usd') {
      console.error('Deposit does not match the order', { orderId, amount, currency });
      return 'ignored';
    }
    await tx.update(orders).set({ status: 'deposit_paid', paymentId, paidAt: new Date() }).where(eq(orders.id, orderId));
    await tx.insert(orderEvents).values({ orderId, from: 'awaiting_deposit', to: 'deposit_paid', actor: 'payment' });
    return 'paid';
  });
}

/** Closes an order whose payment page expired. */
export async function expireOrder(orderId: string) {
  await db().transaction(async (tx) => {
    const changed = await tx
      .update(orders)
      .set({ status: 'cancelled' })
      .where(and(eq(orders.id, orderId), eq(orders.status, 'awaiting_deposit')))
      .returning({ id: orders.id });
    if (changed.length) await tx.insert(orderEvents).values({ orderId, from: 'awaiting_deposit', to: 'cancelled', actor: 'payment' });
  });
}

/** `from` is what the panel showed. If someone else moved the order first, nothing changes. */
export async function moveOrder(orderId: string, from: OrderStatus, to: OrderStatus) {
  if (!canMove(from, to)) throw new HttpError('invalid');
  return db().transaction(async (tx) => {
    const [order] = await tx
      .update(orders)
      .set({ status: to })
      .where(and(eq(orders.id, orderId), eq(orders.status, from)))
      .returning();
    if (!order) throw new HttpError('conflict');
    await tx.insert(orderEvents).values({ orderId, from, to, actor: 'panel' });
    return order;
  });
}

export const PAGE_SIZE = 12;

export async function listOrders({ status, page, samplesOnly }: { status?: OrderStatus; page: number; samplesOnly: boolean }) {
  const scope = samplesOnly ? eq(orders.isSample, true) : undefined;
  const where = and(scope, status ? eq(orders.status, status) : undefined);
  const [rows, groups] = await Promise.all([
    db()
      .select()
      .from(orders)
      .innerJoin(designs, eq(orders.designId, designs.id))
      .where(where)
      .orderBy(desc(orders.createdAt), desc(orders.number))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db()
      .select({ status: orders.status, orders: count(), total: sum(orders.total).mapWith(Number), deposits: sum(orders.deposit).mapWith(Number) })
      .from(orders)
      .where(scope)
      .groupBy(orders.status),
  ]);
  const ids = rows.map((row) => row.orders.id);
  const events = ids.length
    ? await db().select().from(orderEvents).where(inArray(orderEvents.orderId, ids)).orderBy(sql`${orderEvents.createdAt} asc`, orderEvents.id)
    : [];
  const counts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, groups.find((g) => g.status === s)?.orders ?? 0])) as Record<OrderStatus, number>;
  const paid = groups.filter((g) => g.status === 'deposit_paid' || g.status === 'in_production');
  return {
    rows: rows.map((row) => ({ order: row.orders, design: row.designs, events: events.filter((e) => e.orderId === row.orders.id) })),
    counts,
    openValue: paid.reduce((n, g) => n + g.total, 0),
    openDeposits: paid.reduce((n, g) => n + g.deposits, 0),
    matching: status ? counts[status] : Object.values(counts).reduce((a, b) => a + b, 0),
  };
}
