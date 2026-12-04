/**
 * Algerian mobile numbers: 10 digits starting with 05, 06 or 07.
 * Customers type them in many ways ("0661 23 45 67", "+213 661234567",
 * "00213661234567"), so every number is brought to one form before it is
 * stored or compared — otherwise the same customer looks like two people
 * and the fake-order rules can be dodged with a space.
 */
export function normalizeAlgerianPhone(input: string): string | null {
  const digits = input.replace(/[\s.\-()]/g, '');
  const local = digits.replace(/^(?:\+213|00213)/, '0');
  return /^0[567]\d{8}$/.test(local) ? local : null;
}
