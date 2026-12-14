import { shipData } from '../data/shipData';
import { canShipSailRoute } from '../game/world/shipCapabilities';

export interface AIFleetRouteCandidate {
  destinationPortId: string;
  expectedProfit: number;
  routeLength: number;
}

export interface AIFleetShipyardOption {
  shipId: string;
  industryRequirement: number;
}

export interface AIFleetRouteAssignment {
  destinationPortId: string;
  shipId: string;
  shipIndex: number;
}

export interface AIFleetRoutePlan {
  activeRoutes: string[];
  fleetShipIds: string[];
  assignments: AIFleetRouteAssignment[];
  purchasedShipIds: string[];
  purchaseCost: number;
  fleetCapacityShips: number;
  fleetCargoCapacity: number;
  routesAdded: number;
  routesSuspended: number;
}

/**
 * Each active destination receives one real ship from the company's fleet.
 * Repeated ship IDs represent separate vessels; busy ship indexes stay at sea
 * and cannot be assigned again during this quarter.
 */
export const planAIFleetRoutes = (
  cash: number,
  candidates: AIFleetRouteCandidate[],
  previousRoutes: string[],
  ownedShipIds: string[],
  shipyardOptions: AIFleetShipyardOption[],
  industryLevel: number,
  busyShipIndexes: number[] = [],
): AIFleetRoutePlan => {
  const safeCash = Math.max(0, Number.isFinite(cash) ? cash : 0);
  const workingReserve = Math.max(20000, Math.round(safeCash * 0.2));
  let remainingCash = safeCash;
  let purchaseCost = 0;

  const bestByDestination = new Map<string, AIFleetRouteCandidate>();
  candidates.forEach((candidate) => {
    const current = bestByDestination.get(candidate.destinationPortId);
    if (!current || candidate.expectedProfit > current.expectedProfit) {
      bestByDestination.set(candidate.destinationPortId, candidate);
    }
  });

  const orderedCandidates = [...bestByDestination.values()]
    .filter((candidate) =>
      Number.isFinite(candidate.expectedProfit) &&
      candidate.expectedProfit > 0 &&
      Number.isFinite(candidate.routeLength) &&
      candidate.routeLength > 0,
    )
    .sort((left, right) => {
      const leftWasActive = previousRoutes.includes(left.destinationPortId);
      const rightWasActive = previousRoutes.includes(right.destinationPortId);
      const leftScore = left.expectedProfit * (leftWasActive ? 1.03 : 1);
      const rightScore = right.expectedProfit * (rightWasActive ? 1.03 : 1);
      return rightScore - leftScore;
    });

  const fleetShipIds = ownedShipIds.filter((shipId) => Boolean(shipData[shipId]));
  const busyIndexes = new Set(busyShipIndexes);
  const unusedOwnedShips = fleetShipIds
    .map((shipId, shipIndex) => ({ shipId, shipIndex }))
    .filter(({ shipIndex }) => !busyIndexes.has(shipIndex))
    .sort((left, right) =>
      shipData[right.shipId].capacity - shipData[left.shipId].capacity,
    );
  const purchasedShipIds: string[] = [];
  const assignments: AIFleetRouteAssignment[] = [];

  for (const candidate of orderedCandidates) {
    const ownedIndex = unusedOwnedShips.findIndex(({ shipId }) =>
      canShipSailRoute(shipId, candidate.routeLength),
    );

    if (ownedIndex >= 0) {
      const [{ shipId, shipIndex }] = unusedOwnedShips.splice(ownedIndex, 1);
      assignments.push({ destinationPortId: candidate.destinationPortId, shipId, shipIndex });
      continue;
    }

    const affordableShip = shipyardOptions
      .filter((option) => option.industryRequirement <= industryLevel)
      .filter((option) => {
        const design = shipData[option.shipId];
        return Boolean(
          design &&
          canShipSailRoute(option.shipId, candidate.routeLength) &&
          remainingCash - design.basePrice >= workingReserve,
        );
      })
      .sort((left, right) => {
        const leftDesign = shipData[left.shipId];
        const rightDesign = shipData[right.shipId];
        return rightDesign.capacity - leftDesign.capacity ||
          leftDesign.basePrice - rightDesign.basePrice;
      })[0];

    if (!affordableShip) continue;

    const price = shipData[affordableShip.shipId].basePrice;
    const shipIndex = fleetShipIds.length;
    remainingCash -= price;
    purchaseCost += price;
    purchasedShipIds.push(affordableShip.shipId);
    fleetShipIds.push(affordableShip.shipId);
    assignments.push({
      destinationPortId: candidate.destinationPortId,
      shipId: affordableShip.shipId,
      shipIndex,
    });
  }

  const activeRoutes = assignments.map(({ destinationPortId }) => destinationPortId);
  const previous = new Set(previousRoutes);
  const next = new Set(activeRoutes);
  const fleetCargoCapacity = fleetShipIds.reduce(
    (total, shipId) => total + shipData[shipId].capacity,
    0,
  );

  return {
    activeRoutes,
    fleetShipIds,
    assignments,
    purchasedShipIds,
    purchaseCost,
    fleetCapacityShips: fleetShipIds.length,
    fleetCargoCapacity,
    routesAdded: activeRoutes.filter((id) => !previous.has(id)).length,
    routesSuspended: previousRoutes.filter((id) => !next.has(id)).length,
  };
};
