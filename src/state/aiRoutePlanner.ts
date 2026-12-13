export interface AIPassengerRouteCandidate {
  destinationPortId: string;
  passengerCount: number;
  expectedProfit: number;
}

export interface AIPassengerRoutePlan {
  activeRoutes: string[];
  passengerCapacity: number;
  routesAdded: number;
  routesSuspended: number;
}

/**
 * Capital-backed virtual fleet planning. A company keeps a working-cash
 * reserve, then converts the remaining operating capital into passenger
 * capacity. Route count is therefore elastic, not a fixed route limit.
 */
export const planAIPassengerRoutes = (
  cash: number,
  candidates: AIPassengerRouteCandidate[],
  previousRoutes: string[],
): AIPassengerRoutePlan => {
  const safeCash = Math.max(0, Number.isFinite(cash) ? cash : 0);
  const workingReserve = Math.max(20000, Math.round(safeCash * 0.2));
  const fundedShips = Math.floor(Math.max(0, safeCash - workingReserve) / 35000);
  const passengerCapacity = fundedShips * 30;
  const capacitySlots = Math.floor(passengerCapacity / 30);
  const selected = [...candidates]
    .filter((candidate) =>
      candidate.passengerCount > 0 &&
      Number.isFinite(candidate.expectedProfit) &&
      candidate.expectedProfit > 0,
    )
    .sort((left, right) => {
      const leftWasActive = previousRoutes.includes(left.destinationPortId);
      const rightWasActive = previousRoutes.includes(right.destinationPortId);
      const leftScore = left.expectedProfit * (leftWasActive ? 1.03 : 1);
      const rightScore = right.expectedProfit * (rightWasActive ? 1.03 : 1);
      return rightScore - leftScore;
    })
    .slice(0, capacitySlots)
    .map((candidate) => candidate.destinationPortId);
  const previous = new Set(previousRoutes);
  const next = new Set(selected);
  return {
    activeRoutes: selected,
    passengerCapacity,
    routesAdded: selected.filter((id) => !previous.has(id)).length,
    routesSuspended: previousRoutes.filter((id) => !next.has(id)).length,
  };
};
