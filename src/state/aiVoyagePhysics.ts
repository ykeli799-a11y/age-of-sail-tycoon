import { shipData } from '../data/shipData';

// The original world map is 2,160 tiles wide; its longitude scale is about
// ten nautical miles per map tile. AI operations use this for turn-based travel.
export const AI_NAUTICAL_MILES_PER_MAP_UNIT = 10;
export const AI_QUARTER_DAYS = 90;

export interface AIVoyageProgress {
  status: 'outbound' | 'returning';
  remainingDays: number;
  returnDays: number;
}

export interface AIVoyageProgressResult {
  status: 'outbound' | 'returning' | 'completed';
  remainingDays: number;
  arrived: boolean;
  completed: boolean;
}

export const getAIShipSpeedKnots = (shipId: string): number => {
  const design = shipData[shipId];
  if (!design) return 0;

  const powerFactor = design.power / 80;
  const handlingFactor = 0.75 + design.tacking / 400;
  const durabilityFactor = 0.9 + design.durability / 500;

  return Math.max(
    2,
    8 * powerFactor * handlingFactor * durabilityFactor,
  );
};

export const getAISeaTravelDays = (
  routeLength: number,
  shipId: string,
): number => {
  const speedKnots = getAIShipSpeedKnots(shipId);
  if (!Number.isFinite(routeLength) || routeLength <= 0 || speedKnots <= 0) {
    return Number.POSITIVE_INFINITY;
  }

  const nauticalMiles = routeLength * AI_NAUTICAL_MILES_PER_MAP_UNIT;
  return Math.max(1, Math.ceil(nauticalMiles / (speedKnots * 24)));
};

export const advanceAIVoyage = (
  voyage: AIVoyageProgress,
  elapsedDays: number,
): AIVoyageProgressResult => {
  if (!Number.isFinite(elapsedDays) || elapsedDays < 0) {
    throw new Error('Voyage progress requires a non-negative number of days');
  }

  if (voyage.status === 'returning') {
    return voyage.remainingDays <= elapsedDays
      ? { status: 'completed', remainingDays: 0, arrived: false, completed: true }
      : {
          status: 'returning',
          remainingDays: voyage.remainingDays - elapsedDays,
          arrived: false,
          completed: false,
        };
  }

  if (voyage.remainingDays > elapsedDays) {
    return {
      status: 'outbound',
      remainingDays: voyage.remainingDays - elapsedDays,
      arrived: false,
      completed: false,
    };
  }

  const daysAfterArrival = elapsedDays - voyage.remainingDays;
  if (daysAfterArrival >= voyage.returnDays) {
    return { status: 'completed', remainingDays: 0, arrived: true, completed: true };
  }

  return {
    status: 'returning',
    remainingDays: voyage.returnDays - daysAfterArrival,
    arrived: true,
    completed: false,
  };
};
