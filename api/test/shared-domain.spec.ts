import { canTransition, isFinal, nextStatuses, normalizeAlgerianPhone, ORDER_STATUSES, WILAYAS, wilayaName } from '@wassit/shared';

describe('order state machine', () => {
  it('follows the cash-on-delivery path', () => {
    expect(nextStatuses('new')).toEqual(['confirmed', 'cancelled']);
    expect(canTransition('confirmed', 'shipped')).toBe(true);
    expect(canTransition('shipped', 'delivered')).toBe(true);
    expect(canTransition('shipped', 'returned')).toBe(true);
  });

  it('refuses skipped and backward moves', () => {
    expect(canTransition('new', 'shipped')).toBe(false); // must be confirmed by phone first
    expect(canTransition('shipped', 'cancelled')).toBe(false); // already with the courier: it can only come back as "returned"
    expect(canTransition('delivered', 'new')).toBe(false);
  });

  it('has three final statuses, and every status is in the table', () => {
    expect(ORDER_STATUSES.filter(isFinal)).toEqual(['delivered', 'cancelled', 'returned']);
    for (const s of ORDER_STATUSES) expect(Array.isArray(nextStatuses(s))).toBe(true);
  });
});

describe('Algerian phone numbers', () => {
  it.each([
    ['0661234567', '0661234567'],
    ['0661 23 45 67', '0661234567'],
    ['+213 661 23 45 67', '0661234567'],
    ['00213-551-234-567', '0551234567'],
    ['07.71.23.45.67', '0771234567'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeAlgerianPhone(input)).toBe(expected);
  });

  it.each(['0461234567', '066123456', '06612345678', '+33661234567', 'abc'])('refuses %s', (input) => {
    expect(normalizeAlgerianPhone(input)).toBeNull();
  });
});

describe('wilayas', () => {
  it('lists the 58 wilayas by code', () => {
    expect(WILAYAS).toHaveLength(58);
    expect(wilayaName(16)).toBe('Alger');
    expect(wilayaName(31)).toBe('Oran');
    expect(wilayaName(58)).toBe('El Meniaa');
  });
});
