import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Ship } from './fleets';
import type { Sailor } from '../../data/sailorData';

const { sailingFactorMock } = vi.hoisted(() => ({ sailingFactorMock: vi.fn() }));
vi.mock('./voyagePhysics', () => ({
  getSailingSpeedFactor: (...args: unknown[]) => sailingFactorMock(...args),
}));

import { getVoyageSpeed } from './voyageSpeed';

const ship = { id: 'test', name: 'Test', crew: 5, cargo: [], durability: 100 } as Ship;
const captain = { navigationLevel: 1, stats: { seamanship: 75 } } as Sailor;
const calmWind = { direction: 0, speed: 0 };
const noCurrent = { direction: 0, speed: 0 };

describe('trade-voyage speed physics', () => {
  beforeEach(() => sailingFactorMock.mockReset());

  test('converts the normalized sailing multiplier into knots', () => {
    sailingFactorMock.mockReturnValue(1);
    expect(getVoyageSpeed(ship, captain, 0, calmWind, noCurrent)).toBeCloseTo(
      8 * (0.9 + 0.003 + 0.075),
    );
  });

  test('passes the ship, wind, current and compass heading into ship physics', () => {
    sailingFactorMock.mockReturnValue(1);
    getVoyageSpeed(ship, captain, 2, calmWind, noCurrent);
    expect(sailingFactorMock).toHaveBeenCalledWith(
      ship,
      calmWind,
      noCurrent,
      { x: 1, y: 0 },
    );
  });

  test('high wind and a skilled captain no longer hit the legacy 25-to-30 knot ceiling', () => {
    sailingFactorMock.mockReturnValue(1.85);
    const expertCaptain = {
      navigationLevel: 30,
      stats: { seamanship: 100 },
    } as Sailor;
    const speed = getVoyageSpeed(
      ship,
      expertCaptain,
      0,
      { direction: 0, speed: 7 },
      { direction: 0, speed: 7 },
    );
    expect(speed).toBeCloseTo(8 * 1.85 * 1.09);
    expect(speed).toBeLessThan(17);
  });

  test('ship physics can reduce speed for damage, cargo and insufficient crew', () => {
    sailingFactorMock.mockReturnValueOnce(1).mockReturnValueOnce(0.5);
    const healthySpeed = getVoyageSpeed(ship, captain, 0, calmWind, noCurrent);
    const impairedSpeed = getVoyageSpeed(
      { ...ship, durability: 50, crew: 1, cargo: [{ type: 'grain', quantity: 80 }] },
      captain,
      0,
      calmWind,
      noCurrent,
    );
    expect(impairedSpeed).toBeLessThan(healthySpeed);
  });

  test('captain skill improves speed within a bounded range', () => {
    sailingFactorMock.mockReturnValue(1);
    const novice = getVoyageSpeed(
      ship,
      { navigationLevel: 0, stats: { seamanship: 40 } } as Sailor,
      0,
      calmWind,
      noCurrent,
    );
    const expert = getVoyageSpeed(
      ship,
      { navigationLevel: 30, stats: { seamanship: 100 } } as Sailor,
      0,
      calmWind,
      noCurrent,
    );
    expect(expert).toBeGreaterThan(novice);
    expect(expert / novice).toBeLessThan(1.3);
  });
});
