export interface PassengerFareInput {
  companyHomePortId: string;
  destinationPortId: string;
  seaRouteDistance: number;
  baseFare?: number;
  demandMultiplier?: number;
  eventMultiplier?: number;
}

export interface PassengerFareQuote {
  companyHomePortId: string;
  destinationPortId: string;
  seaRouteDistance: number;
  distanceBand: 'short' | 'medium' | 'long' | 'ocean';
  distanceMultiplier: number;
  demandMultiplier: number;
  eventMultiplier: number;
  farePerPassenger: number;
}

const DISTANCE_BANDS = [
  { maximum: 250, name: 'short', multiplier: 1 },
  { maximum: 600, name: 'medium', multiplier: 1.5 },
  { maximum: 1200, name: 'long', multiplier: 2.2 },
  { maximum: Number.POSITIVE_INFINITY, name: 'ocean', multiplier: 3 },
] as const;

const clampMultiplier = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : 1));

/**
 * Quotes a passenger fare for one company and one destination.
 * Distance is the navigable sea-route length, not straight-line distance.
 * Every company supplies its own headquarters port, so rival companies do
 * not inherit the player's home-port pricing.
 */
export const getPassengerFareQuote = ({
  companyHomePortId,
  destinationPortId,
  seaRouteDistance,
  baseFare = 20,
  demandMultiplier = 1,
  eventMultiplier = 1,
}: PassengerFareInput): PassengerFareQuote => {
  if (!companyHomePortId || !destinationPortId) {
    throw new Error('Passenger fare requires a company home port and destination');
  }
  if (!Number.isFinite(seaRouteDistance) || seaRouteDistance < 0) {
    throw new Error('Passenger fare requires a valid sea-route distance');
  }
  if (!Number.isFinite(baseFare) || baseFare < 0) {
    throw new Error('Passenger base fare must be a non-negative number');
  }

  const band = DISTANCE_BANDS.find(({ maximum }) => seaRouteDistance <= maximum)!;
  const safeDemandMultiplier = clampMultiplier(demandMultiplier, 0.5, 2.5);
  const safeEventMultiplier = clampMultiplier(eventMultiplier, 0.5, 2);

  return {
    companyHomePortId,
    destinationPortId,
    seaRouteDistance,
    distanceBand: band.name,
    distanceMultiplier: band.multiplier,
    demandMultiplier: safeDemandMultiplier,
    eventMultiplier: safeEventMultiplier,
    farePerPassenger: Math.max(
      1,
      Math.round(
        baseFare *
          band.multiplier *
          safeDemandMultiplier *
          safeEventMultiplier,
      ),
    ),
  };
};

export interface PassengerDemandQuote {
  baseDemand: number;
  demand: number;
  demandMultiplier: number;
}

/** Demand is shared by every operator; events affect the ports at both ends. */
export const getPassengerDemand = (
  originEconomy: number,
  destinationEconomy: number,
  eventMultiplier = 1,
): PassengerDemandQuote => {
  if (
    !Number.isFinite(originEconomy) ||
    !Number.isFinite(destinationEconomy) ||
    originEconomy < 0 ||
    destinationEconomy < 0
  ) {
    throw new Error('Passenger demand requires valid port economy values');
  }
  // Existing city economy is the available commercial/tourism proxy. Weight\n  // the destination more heavily so demand is directional: travelers prefer\n  // visiting stronger commercial centers over making the reverse journey.\n  const baseDemand = Math.max(4, Math.round((originEconomy * 0.7 + destinationEconomy * 1.3) / 45));
  const safeEventMultiplier = clampMultiplier(eventMultiplier, 0.25, 2);
  const demand = Math.max(0, Math.min(100, Math.round(baseDemand * safeEventMultiplier)));
  return {
    baseDemand,
    demand,
    demandMultiplier: clampMultiplier(demand / baseDemand, 0.5, 2.5),
  };
};
