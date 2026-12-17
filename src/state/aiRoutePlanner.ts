import { shipData } from '../data/shipData';
import { canShipSailRoute } from '../game/world/shipCapabilities';
import { getAIShipSpeedKnots } from './aiVoyagePhysics';

export interface AIFleetRouteCandidate {
  destinationPortId: string;
  expectedProfit: number;
  routeLength: number;
  requiredCapacity?: number;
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

const getUsableCapacity = (shipId: string): number => {
  const design = shipData[shipId];
  return design ? Math.max(0, design.capacity - design.minimumCrew) : 0;
};

const compareShipFit = (leftId: string, rightId: string, requiredCapacity: number): number => {
  const leftCapacity = getUsableCapacity(leftId);
  const rightCapacity = getUsableCapacity(rightId);
  const leftFits = leftCapacity >= requiredCapacity;
  const rightFits = rightCapacity >= requiredCapacity;

  if (leftFits !== rightFits) return leftFits ? -1 : 1;
  if (leftFits && rightFits && leftCapacity !== rightCapacity) {
    return leftCapacity - rightCapacity;
  }
  if (!leftFits && !rightFits && leftCapacity !== rightCapacity) {
    return rightCapacity - leftCapacity;
  }

  const speedDifference = getAIShipSpeedKnots(rightId) - getAIShipSpeedKnots(leftId);
  if (speedDifference !== 0) return speedDifference;
  return shipData[leftId].basePrice - shipData[rightId].basePrice;
};

/**
 * Assigns one actual vessel to each active destination. Prefer the smallest
 * vessel that can carry the forecast load. If no available vessel can meet
 * the forecast capacity, the route is skipped rather than under-equipped.
 * Speed breaks capacity ties, then purchase price.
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
    .filter(({ shipIndex }) => !busyIndexes.has(shipIndex));
  const purchasedShipIds: string[] = [];
  const assignments: AIFleetRouteAssignment[] = [];

  for (const candidate of orderedCandidates) {
    const requiredCapacity = Math.max(0, candidate.requiredCapacity ?? 0);
    const ownedIndex = unusedOwnedShips
      .map((ship, index) => ({ ...ship, index }))
      .filter(({ shipId }) =>
        canShipSailRoute(shipId, candidate.routeLength) &&
        getUsableCapacity(shipId) >= requiredCapacity,
      )
      .sort((left, right) => compareShipFit(left.shipId, right.shipId, requiredCapacity))[0]?.index;

    if (ownedIndex !== undefined) {
      const [{ shipId, shipIndex }] = unusedOwnedShips.splice(ownedIndex, 1);
      assignments.push({ destinationPortId: candidate.destinationPortId, shipId, shipIndex });
      continue;
    }

    const affordableShips = shipyardOptions
      .filter((option) => option.industryRequirement <= industryLevel)
      .filter((option) => {
        const design = shipData[option.shipId];
        return Boolean(
          design &&
          canShipSailRoute(option.shipId, candidate.routeLength) &&
          getUsableCapacity(option.shipId) >= requiredCapacity &&
          remainingCash - design.basePrice >= workingReserve,
        );
      })
      .sort((left, right) =>
        compareShipFit(left.shipId, right.shipId, requiredCapacity),
      );
    const affordableShip = affordableShips[0];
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
    (total, shipId) => total + getUsableCapacity(shipId),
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
