import { describe, expect, it } from 'vitest';
import {
  calculateAICompanyQuarterProfit,
  calculateAICompanyQuarterSettlement,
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


describe('AI company quarter cash reconciliation', () => {
  it('keeps closing cash equal to opening cash plus reported profit', () => {
    const settlement = calculateAICompanyQuarterSettlement(
      100000,
      100000 - 12000 + 85000 - 18000,
      85000,
      18000,
      12000,
    );

    expect(settlement.overhead).toBe(250);
    expect(settlement.totalCosts).toBe(30250);
    expect(settlement.profit).toBe(54750);
    expect(settlement.closingCash).toBe(154750);
    expect(settlement.closingCash).toBe(100000 + settlement.profit);
  });

  it('caps overhead at available cash and does not create negative closing cash', () => {
    const settlement = calculateAICompanyQuarterSettlement(
      1000,
      120,
      0,
      880,
      0,
    );

    expect(settlement.overhead).toBe(120);
    expect(settlement.totalCosts).toBe(1000);
    expect(settlement.profit).toBe(-1000);
    expect(settlement.closingCash).toBe(0);
  });
});
