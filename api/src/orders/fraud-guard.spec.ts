import { assessNewOrder, GUARD_RULES, type RecentOrder } from './fraud-guard';

const now = new Date('2026-12-04T12:00:00Z');
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
const order = (over: Partial<RecentOrder> = {}): RecentOrder => ({
  id: 'o1',
  productId: 'baby-walker',
  status: 'new',
  createdAt: minutesAgo(1),
  ...over,
});

describe('assessNewOrder', () => {
  it('accepts a first order', () => {
    expect(assessNewOrder([], 'baby-walker', now)).toEqual({ kind: 'accept' });
  });

  it('turns a double click into the first order (same phone, same product, 2 minutes)', () => {
    expect(assessNewOrder([order()], 'baby-walker', now)).toEqual({ kind: 'duplicate', existingOrderId: 'o1' });
  });

  it('accepts the same product again later, or once the first order moved on', () => {
    expect(assessNewOrder([order({ createdAt: minutesAgo(5) })], 'baby-walker', now).kind).toBe('accept');
    expect(assessNewOrder([order({ status: 'confirmed' })], 'baby-walker', now).kind).toBe('accept');
  });

  it(`refuses the ${GUARD_RULES.maxOrdersPerPhone + 1}th order from one phone in 10 minutes`, () => {
    const three = [1, 2, 3].map((i) => order({ id: `o${i}`, productId: `p${i}`, createdAt: minutesAgo(3 + i) }));
    expect(assessNewOrder(three, 'baby-walker', now)).toEqual({ kind: 'reject', reason: 'TOO_MANY_ORDERS' });
    // the same three orders, but older than the window: fine
    const old = three.map((o) => ({ ...o, createdAt: minutesAgo(11) }));
    expect(assessNewOrder(old, 'baby-walker', now).kind).toBe('accept');
  });
});
