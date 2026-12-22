export const ORDER_STATUSES = ['awaiting_deposit', 'deposit_paid', 'in_production', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** What a person in the panel may do. The first deposit only ever arrives through the payment provider. */
const MANUAL_MOVES: Record<OrderStatus, readonly OrderStatus[]> = {
  awaiting_deposit: ['cancelled'],
  deposit_paid: ['in_production', 'cancelled'],
  in_production: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export const nextStatuses = (status: OrderStatus) => MANUAL_MOVES[status];
export const canMove = (from: OrderStatus, to: OrderStatus) => MANUAL_MOVES[from].includes(to);
export const isPaid = (status: OrderStatus) => status === 'deposit_paid' || status === 'in_production' || status === 'delivered';
export const orderNumber = (n: number) => `OC-${String(1000 + n)}`;
