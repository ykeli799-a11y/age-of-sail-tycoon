import { describe, expect, it } from 'vitest';
import {
  calculateAICompanyQuarterProfit,
  calculatePlayerQuarterProfit,
} from './aiCompanyAccounting';

describe('AI company quarterly accounting', () => {
  it('deducts operating costs, ship purchases and overhead from revenue', () => {
    expect(calculateAICompanyQuarterProfit(120000, 30000, 40000, 500))
      .toBe(49500);
  });

  it('records a loss when fleet investment exceeds the quarter revenue', () => {
    expect(calculateAICompanyQuarterProfit(10000, 2000, 30000, 250))
      .toBe(-22250);
  });
});

describe('player quarterly accounting', () => {
  it('deducts direct voyage costs from transport revenue', () => {
    expect(calculatePlayerQuarterProfit(85000, 12000)).toBe(73000);
  });

  it('keeps a loss when direct costs exceed revenue', () => {
    expect(calculatePlayerQuarterProfit(5000, 9000)).toBe(-4000);
  });
});
