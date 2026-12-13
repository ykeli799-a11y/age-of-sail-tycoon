import { shipData } from '../data/shipData';

// The original world map is 2,160 tiles wide; its longitude scale is about
// ten nautical miles per map tile. AI operations use this for turn-based travel.
export const AI_NAUTICAL_MILES_PER_MAP_UNIT = 10;
export const AI_QUARTER_DAYS = 90;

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
