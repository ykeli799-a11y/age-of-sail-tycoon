import { describe, expect, test } from 'vitest';
import type { Ship } from './fleets';
import { getSailingSpeedFactor } from './voyagePhysics';

const makeShip = (id: string, crew: number, durability: number): Ship => ({
  id,
  name: 'Test ship',
  crew,
  cargo: [],
  durability,
});

describe('ship-specific sailing physics', () => {
  const calm = { direction: 0, speed: 0 };
  const eastward = { x: 1, y: 0 };

  test('different ship designs produce different speeds', () => {
    const fastShip = makeShip('6', 10, 30);
    const heavyShip = makeShip('11', 45, 80);

    expect(getSailingSpeedFactor(fastShip, calm, calm, eastward)).toBeGreaterThan(
      getSailingSpeedFactor(heavyShip, calm, calm, eastward),
    );
  });

  test('a tailwind is faster than a headwind', () => {
    const ship = makeShip('6', 10, 30);
    const tailwind = { direction: 2, speed: 7 };
    const headwind = { direction: 6, speed: 7 };

    expect(getSailingSpeedFactor(ship, tailwind, calm, eastward)).toBeGreaterThan(
      getSailingSpeedFactor(ship, headwind, calm, eastward),
    );
  });

  test('low crew, heavy cargo and damage reduce speed', () => {
    const healthy = makeShip('6', 10, 30);
    const impaired = makeShip('6', 0, 8);
    impaired.cargo = [{ type: 'grain', quantity: 120 }];

    expect(getSailingSpeedFactor(healthy, calm, calm, eastward)).toBeGreaterThan(
      getSailingSpeedFactor(impaired, calm, calm, eastward),
    );
  });
});
