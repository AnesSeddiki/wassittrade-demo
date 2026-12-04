import { ORDER_STATUSES } from '@wassit/shared';
import { describe, expect, it } from 'vitest';
import { ACTION_LABELS, formatDA, STATUS_LABELS } from './format';

describe('formatDA', () => {
  it('groups thousands with a space that never breaks across lines', () => {
    expect(formatDA(6500)).toBe('6 500 DA');
    expect(formatDA(1234567)).toBe('1 234 567 DA');
    expect(formatDA(400)).toBe('400 DA');
  });
});

describe('labels', () => {
  it('has a label and a button text for every status of the shared state machine', () => {
    for (const s of ORDER_STATUSES) {
      expect(STATUS_LABELS[s]).toBeTruthy();
      expect(ACTION_LABELS[s]).toBeTruthy();
    }
  });
});
