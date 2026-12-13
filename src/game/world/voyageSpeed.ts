import type { Sailor } from '../../data/sailorData';
import type { Velocity } from '../../state/state';
import type { Ship } from './fleets';
import { getSailingSpeedFactor } from './voyagePhysics';

// Direction indexes match the eight compass headings used by sea routes.
const headingVectors = [
  { x: 0, y: -1 },
  { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
  { x: 1, y: 0 },
  { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: 0, y: 1 },
  { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: -1, y: 0 },
  { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
] as const;

// The legacy shipSpeed formula produces values above 30 before captain and
// durability modifiers, so its ceiling collapses different ships to ~25 knots.
// Trade voyages use the normalized ship-physics multiplier instead.
export const VOYAGE_SPEED_RULES = {
  referenceKnots: 8,
  minimumNavigationLevel: 0,
  maximumNavigationLevel: 30,
  minimumSeamanship: 0,
  maximumSeamanship: 100,
} as const;

export const getVoyageSpeed = (
  ship: Ship,
  captain: Pick<Sailor, 'navigationLevel' | 'stats'>,
  heading: number,
  wind: Velocity,
  current: Velocity,
): number => {
  const normalizedHeading = ((Math.round(heading) % 8) + 8) % 8;
  const sailingFactor = getSailingSpeedFactor(
    ship,
    wind,
    current,
    headingVectors[normalizedHeading],
  );

  // Captain skill remains meaningful, but can no longer multiply the ship's
  // speed into the legacy 30-knot ceiling.
  const navigationLevel = Math.max(
    VOYAGE_SPEED_RULES.minimumNavigationLevel,
    Math.min(VOYAGE_SPEED_RULES.maximumNavigationLevel, captain.navigationLevel),
  );
  const seamanship = Math.max(
    VOYAGE_SPEED_RULES.minimumSeamanship,
    Math.min(VOYAGE_SPEED_RULES.maximumSeamanship, captain.stats.seamanship),
  );
  const captainFactor = 0.9 + navigationLevel * 0.003 + seamanship * 0.001;

  return VOYAGE_SPEED_RULES.referenceKnots * sailingFactor * captainFactor;
};
