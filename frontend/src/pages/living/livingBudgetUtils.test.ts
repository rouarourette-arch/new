import { describe, expect, it } from 'vitest';
import { formatLivingTnd } from './livingBudgetUtils';

describe('Living budget currency formatting', () => {
  it('labels values in TND and keeps the cap precision', () => {
    expect(formatLivingTnd(2000)).toBe('2000.00 TND');
    expect(formatLivingTnd(12.5)).toBe('12.50 TND');
  });
});
