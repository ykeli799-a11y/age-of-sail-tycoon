export interface AIFleetRouteCandidate {
  destinationPortId: string;
  expectedProfit: number;
}

export interface AIFleetRoutePlan {
  activeRoutes: string[];
  fleetCapacityShips: number;
  routesAdded: number;
  routesSuspended: number;
}

/**
 * One ship is assigned to one destination voyage. Fleet size is financed by
 * cash after a working reserve; passenger seats and cargo space share that
 * ship's hold and therefore never create separate capacity pools.
 */
export const planAIFleetRoutes = (
  cash: number,
  candidates: AIFleetRouteCandidate[],
  previousRoutes: string[],
): AIFleetRoutePlan => {
  const safeCash = Math.max(0, Number.isFinite(cash) ? cash : 0);
  const workingReserve = Math.max(20000, Math.round(safeCash * 0.2));
  const fleetCapacityShips = Math.floor(Math.max(0, safeCash - workingReserve) / 35000);
  const bestByDestination = new Map<string, AIFleetRouteCandidate>();
  candidates.forEach((candidate) => {
    const current = bestByDestination.get(candidate.destinationPortId);
    if (!current || candidate.expectedProfit > current.expectedProfit) {
      bestByDestination.set(candidate.destinationPortId, candidate);
    }
  });
  const selected = [...bestByDestination.values()]
    .filter((candidate) =>
      Number.isFinite(candidate.expectedProfit) && candidate.expectedProfit > 0,
    )
    .sort((left, right) => {
      const leftWasActive = previousRoutes.includes(left.destinationPortId);
      const rightWasActive = previousRoutes.includes(right.destinationPortId);
      const leftScore = left.expectedProfit * (leftWasActive ? 1.03 : 1);
      const rightScore = right.expectedProfit * (rightWasActive ? 1.03 : 1);
      return rightScore - leftScore;
    })
    .slice(0, fleetCapacityShips)
    .map((candidate) => candidate.destinationPortId);
  const previous = new Set(previousRoutes);
  const next = new Set(selected);
  return {
    activeRoutes: selected,
    fleetCapacityShips,
    routesAdded: selected.filter((id) => !previous.has(id)).length,
    routesSuspended: previousRoutes.filter((id) => !next.has(id)).length,
  };
};
