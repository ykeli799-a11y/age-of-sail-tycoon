export const calculateAICompanyQuarterProfit = (
  revenue: number,
  operatingCosts: number,
  fleetPurchaseCost: number,
  overhead: number,
): number =>
  revenue - operatingCosts - fleetPurchaseCost - overhead;

/** Player quarter profit is revenue after direct voyage expenses. */
export const calculatePlayerQuarterProfit = (
  revenue: number,
  directCosts: number,
): number => revenue - directCosts;


export interface AICompanyQuarterSettlement {
  overhead: number;
  totalCosts: number;
  profit: number;
  closingCash: number;
}

/** Keep the rival's reported profit and actual closing cash on one ledger. */
export const calculateAICompanyQuarterSettlement = (
  startingCash: number,
  cashBeforeOverhead: number,
  revenue: number,
  operatingCosts: number,
  fleetPurchaseCost: number,
): AICompanyQuarterSettlement => {
  const overhead = Math.min(
    Math.max(0, cashBeforeOverhead),
    Math.max(250, Math.round(Math.max(0, startingCash) * 0.002)),
  );
  const totalCosts = operatingCosts + fleetPurchaseCost + overhead;
  const profit = revenue - totalCosts;

  return {
    overhead,
    totalCosts,
    profit,
    closingCash: cashBeforeOverhead - overhead,
  };
};
