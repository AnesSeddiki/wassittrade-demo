import type { OrderStatus } from '@wassit/shared';

/**
 * Fake and accidental orders cost a cash-on-delivery merchant real money:
 * the courier is paid for a parcel nobody accepts. Two cheap rules catch the
 * most common cases before an order is even saved.
 *
 * Pure function: the past orders and the time come in as arguments, so the
 * rules are tested with plain data — no database, no waiting.
 */
export const GUARD_RULES = {
  /** Same phone + same product within this window = the customer clicked twice. */
  duplicateWindowMs: 2 * 60_000,
  /** More than this many orders from one phone in the window below = spam. */
  maxOrdersPerPhone: 3,
  rateWindowMs: 10 * 60_000,
} as const;

export interface RecentOrder {
  id: string;
  productId: string;
  status: OrderStatus;
  createdAt: Date;
}

export type GuardDecision =
  | { kind: 'accept' }
  | { kind: 'duplicate'; existingOrderId: string }
  | { kind: 'reject'; reason: 'TOO_MANY_ORDERS' };

/** `recent` = this phone's orders of the last GUARD_RULES.rateWindowMs. */
export function assessNewOrder(recent: readonly RecentOrder[], productId: string, now: Date): GuardDecision {
  const t = now.getTime();
  const duplicate = recent.find(
    (o) => o.productId === productId && o.status === 'new' && t - o.createdAt.getTime() <= GUARD_RULES.duplicateWindowMs,
  );
  // A double click must not create a second parcel: answer with the first order instead (idempotent).
  if (duplicate) return { kind: 'duplicate', existingOrderId: duplicate.id };

  const inWindow = recent.filter((o) => t - o.createdAt.getTime() <= GUARD_RULES.rateWindowMs);
  if (inWindow.length >= GUARD_RULES.maxOrdersPerPhone) return { kind: 'reject', reason: 'TOO_MANY_ORDERS' };

  return { kind: 'accept' };
}
