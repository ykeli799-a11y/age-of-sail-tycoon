import type { Ship } from './fleets';
import { shipData } from '../../data/shipData';

export interface SeaCondition {
  direction: number;
  speed: number;
}

const directionVectors = [
  { x: 0, y: -1 },
  { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
  { x: 1, y: 0 },
  { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: 0, y: 1 },
  { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: -1, y: 0 },
  { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
];

const directionalEffect = (
  condition: SeaCondition,
  heading: { x: number; y: number },
) => {
  const direction = directionVectors[((Math.round(condition.direction) % 8) + 8) % 8];
  const alignment = direction.x * heading.x + direction.y * heading.y;
  return alignment * Math.max(0, Math.min(7, condition.speed)) / 7;
};

/**
 * Returns the ship's actual movement multiplier for this simulation tick.
 * Ship design, crew, cargo, damage, wind and current all contribute.
 */
export const getSailingSpeedFactor = (
  ship: Ship,
  wind: SeaCondition,
  current: SeaCondition,
  heading: { x: number; y: number },
) => {
  const design = shipData[ship.id];
  if (!design) return 0.75;

  const crewRatio = Math.max(0, Math.min(1, ship.crew / design.minimumCrew));
  const cargoUnits = ship.cargo.reduce((sum, item) => sum + item.quantity, 0);
  const cargoRatio = Math.max(0, Math.min(1, cargoUnits / design.capacity));
  const conditionRatio = Math.max(0.25, Math.min(1, ship.durability / design.durability));

  const hullSpeed = 0.65 + design.power / 250 + design.tacking / 500;
  const crewFactor = 0.72 + crewRatio * 0.28;
  const loadFactor = 1 - cargoRatio * 0.18;
  const damageFactor = 0.65 + conditionRatio * 0.35;
  const windFactor = 1 + directionalEffect(wind, heading) * 0.38;
  const currentFactor = 1 + directionalEffect(current, heading) * 0.22;

  return Math.max(
    0.35,
    Math.min(1.85, hullSpeed * crewFactor * loadFactor * damageFactor * windFactor * currentFactor),
  );
};
