import { nanoid } from 'nanoid';
import { eq } from 'drizzle-orm';
import type { Cabin } from '@/domain/cabin';
import type { OrderStatus } from '@/domain/orders';
import { db } from '@/server/db';
import { saveDesign } from '@/server/designs';
import { orderEvents, orders } from '@/server/schema';

/** Invented orders for the read-only sample panel. Safe to run again: it replaces the previous samples. */
const people: [string, Partial<Cabin>, OrderStatus, number][] = [
  ['Marta Ixcot', { wood: 'charred', roof: 'shed', interior: 'walnut' }, 'in_production', 41],
  ['Daniel Osei', { modules: 4, wood: 'thermo', solar: true }, 'in_production', 36],
  ['Lucía Barrientos', { modules: 2, windows: 'ribbon', stove: false }, 'delivered', 88],
  ['Tomás Agreda', { wood: 'silver', roof: 'green' }, 'deposit_paid', 12],
  ['Ingrid Solheim', { modules: 4, wood: 'charred', windows: 'glazed', roof: 'green', interior: 'walnut', solar: true }, 'deposit_paid', 9],
  ['Rafael Quiñónez', { modules: 2, windows: 'casement', deck: false }, 'cancelled', 27],
  ['Priya Raman', { interior: 'clay' }, 'deposit_paid', 6],
  ['Camila Duarte', { modules: 3, wood: 'thermo', windows: 'ribbon', roof: 'shed' }, 'awaiting_deposit', 1],
  ['Hugo Lemaire', { modules: 2, wood: 'silver', interior: 'clay' }, 'delivered', 74],
  ['Sofía Coy', { modules: 4, solar: true, roof: 'shed' }, 'in_production', 22],
  ['Owen Whitlock', { modules: 3, wood: 'charred', windows: 'casement' }, 'awaiting_deposit', 0],
  ['Elena Pacay', { modules: 2, interior: 'birch', roof: 'green' }, 'deposit_paid', 4],
  ['Jonas Meier', { modules: 4, wood: 'larch', interior: 'walnut' }, 'delivered', 61],
];
const base: Cabin = { modules: 3, wood: 'larch', windows: 'glazed', roof: 'gable', interior: 'birch', deck: true, stove: true, solar: false };
const PATH: Record<OrderStatus, OrderStatus[]> = {
  awaiting_deposit: ['awaiting_deposit'],
  deposit_paid: ['awaiting_deposit', 'deposit_paid'],
  in_production: ['awaiting_deposit', 'deposit_paid', 'in_production'],
  delivered: ['awaiting_deposit', 'deposit_paid', 'in_production', 'delivered'],
  cancelled: ['awaiting_deposit', 'cancelled'],
};
const DAY = 86_400_000;

await db().delete(orders).where(eq(orders.isSample, true));
for (const [name, change, status, days] of people.sort((a, b) => b[3] - a[3])) {
  const design = await saveDesign({ ...base, ...change });
  const createdAt = new Date(Date.now() - days * DAY - 3 * 3600_000);
  const path = PATH[status];
  const at = (i: number) => new Date(createdAt.getTime() + (i < 2 ? i * 240_000 : (i - 1) * (days / 4) * DAY));
  const email = `${name.normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase().replace(' ', '.')}@example.com`;
  const [order] = await db().insert(orders).values({
    token: nanoid(32), designId: design.id, customerName: name, customerEmail: email, locale: 'en', provider: 'simulated',
    total: design.quote.total, deposit: design.quote.deposit, status, isSample: true, createdAt, paidAt: path.includes('deposit_paid') ? at(1) : null,
  }).returning();
  await db().insert(orderEvents).values(path.map((to, i) => ({
    orderId: order.id, from: path[i - 1] ?? null, to, createdAt: at(i),
    actor: i === 0 ? ('customer' as const) : to === 'deposit_paid' ? ('payment' as const) : ('panel' as const),
  })));
}
console.log(`Added ${people.length} sample orders.`);
process.exit(0);
