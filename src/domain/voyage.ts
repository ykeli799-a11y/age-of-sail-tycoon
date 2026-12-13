import type { Ship } from './models';

export interface SeaCondition {
  windDirection: number;
  windStrength: number;
  currentDirection: number;
  currentStrength: number;
}

const vectors = [
  { x: 0, y: -1 }, { x: Math.SQRT1_2, y: -Math.SQRT1_2 },
  { x: 1, y: 0 }, { x: Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: 0, y: 1 }, { x: -Math.SQRT1_2, y: Math.SQRT1_2 },
  { x: -1, y: 0 }, { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
];

function alignment(direction: number, heading: { x: number; y: number }): number {
  const vector = vectors[((Math.round(direction) % 8) + 8) % 8];
  return vector.x * heading.x + vector.y * heading.y;
}

/** Shared speed rule for player and computer-controlled ships. */
export function calculateVoyageSpeed(ship: Ship, condition: SeaCondition, heading: { x: number; y: number }): number {
  const loadRatio = Math.min(1, (ship.passengers + ship.cargo) / Math.max(1, ship.capacity));
  const hull = 0.7 + ship.speed / 100;
  const load = 1 - loadRatio * 0.2;
  const conditionFactor = Math.max(0.25, Math.min(1, ship.durability / 100));
  const wind = 1 + alignment(condition.windDirection, heading) * Math.min(1, condition.windStrength / 7) * 0.35;
  const current = 1 + alignment(condition.currentDirection, heading) * Math.min(1, condition.currentStrength / 7) * 0.2;
  return Math.max(0.25, Math.min(1.8, hull * load * conditionFactor * wind * current));
}
