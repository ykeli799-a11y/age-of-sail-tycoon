import { describe, expect, it } from 'vitest';
import type { Ship } from './fleets';
import {
  canConvoySailRoute,
  getConvoyMovementSpeed,
  getConvoyProfile,
} from './convoys';

const makeShip = (id: string): Ship => ({
  id,
  name: `Ship ${id}`,
  crew: 20,
  cargo: [],
  durability: 100,
});

describe('convoy formation rules', () => {
  it('requires at least two different ships', () => {
    expect(getConvoyProfile([{ shipNumber: 0, ship: makeShip('9') }])).toBeNull();
    expect(getConvoyProfile([
      { shipNumber: 0, ship: makeShip('9') },
      { shipNumber: 0, ship: makeShip('10') },
    ])).toBeNull();
  });

  it('combines cargo and guns while the shortest-range ship limits the route', () => {
    const members = [
      { shipNumber: 2, ship: makeShip('9') },
      { shipNumber: 5, ship: makeShip('1') },
    ];
    const profile = getConvoyProfile(members);

    expect(profile).not.toBeNull();
    expect(profile?.shipCount).toBe(2);
    expect(profile?.cargoCapacity).toBeGreaterThan(50);
    expect(profile?.maximumGuns).toBeGreaterThan(0);
    expect(profile?.maximumRouteLength).toBe(320);
    expect(profile?.limitingShipNumber).toBe(5);
    expect(profile?.roles.merchant).toBe(1);
    expect(profile?.roles.coastal).toBe(1);
    expect(canConvoySailRoute(members, 320)).toBe(true);
    expect(canConvoySailRoute(members, 321)).toBe(false);
  });

  it('uses the slowest member speed for the whole formation', () => {
    expect(getConvoyMovementSpeed([12, 9, 15])).toBe(9);
    expect(getConvoyMovementSpeed([12])).toBe(0);
    expect(getConvoyMovementSpeed([12, Number.NaN])).toBe(0);
    expect(getConvoyMovementSpeed([12, -1])).toBe(0);
    expect(getConvoyMovementSpeed([8, 8])).toBe(8);
  });
});
