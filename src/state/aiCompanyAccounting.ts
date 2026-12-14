export const calculateAICompanyQuarterProfit = (
  revenue: number,
  operatingCosts: number,
  fleetPurchaseCost: number,
  overhead: number,
): number =>
  revenue - operatingCosts - fleetPurchaseCost - overhead;
