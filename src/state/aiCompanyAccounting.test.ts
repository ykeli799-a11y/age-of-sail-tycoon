import { describe, expect, it } from 'vitest';
import { calculateAICompanyQuarterProfit } from './aiCompanyAccounting';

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
