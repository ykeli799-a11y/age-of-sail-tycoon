import { shipData } from '../data/source/shipData';

export interface SeaCondition {
  direction: number;
  speed: number;
}

export interface VoyageShipModel {
  id: string;
  crew: number;
  cargoUnits: number;
  durability: number;
}

const headingVectors = [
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
): number => {
  const direction = headingVectors[((Math.round(condition.direction) % 8) + 8) % 8];
  const alignment = direction.x * heading.x + direction.y * heading.y;
  return alignment * Math.max(0, Math.min(7, condition.speed)) / 7;
};

/** Original-source ship design, crew, cargo, durability, wind and current all affect speed. */
export const getSailingSpeedFactor = (
  ship: VoyageShipModel,
  wind: SeaCondition,
  current: SeaCondition,
  headingIndex: number,
): number => {
  const design = shipData[ship.id];
  if (!design) return 0.75;
  const heading = headingVectors[((Math.round(headingIndex) % 8) + 8) % 8];
  const crewRatio = Math.max(0, Math.min(1, ship.crew / design.minimumCrew));
  const cargoRatio = Math.max(0, Math.min(1, ship.cargoUnits / design.capacity));
  const conditionRatio = Math.max(0.25, Math.min(1, ship.durability / design.durability));
  const hullSpeed = 0.65 + design.power / 250 + design.tacking / 500;
  const crewFactor = 0.72 + crewRatio * 0.28;
  const loadFactor = 1 - cargoRatio * 0.18;
  const damageFactor = 0.65 + conditionRatio * 0.35;
  const windFactor = 1 + directionalEffect(wind, heading) * 0.38;
  const currentFactor = 1 + directionalEffect(current, heading) * 0.22;
  return Math.max(0.35, Math.min(1.85, hullSpeed * crewFactor * loadFactor * damageFactor * windFactor * currentFactor));
};
