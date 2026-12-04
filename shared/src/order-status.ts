/**
 * The life of a cash-on-delivery order, as a state machine.
 *
 *   new ──► confirmed ──► shipped ──► delivered
 *    │          │            │
 *    └──────────┴──► cancelled   └──► returned
 *
 * The customer pays the courier at the door, so an order only becomes money
 * at "delivered". Every other move is listed here, once, and both the API
 * (to refuse a wrong move) and the web app (to show only the allowed
 * buttons) read this same table.
 */
export const ORDER_STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: [],
  cancelled: [],
  returned: [],
};

/** The statuses an order can move to from `from` (empty = final status). */
export function nextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isFinal(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}
