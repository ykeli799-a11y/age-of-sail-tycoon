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
