import { describe, expect, test } from 'vitest';
import { canShipSailRoute, getShipCapabilities } from './shipCapabilities';

describe('ship capability profiles', () => {
  test('coastal hulls are limited to short routes', () => {
    expect(getShipCapabilities('19').rangeLabel).toBe('近海');
    expect(canShipSailRoute('19', 180)).toBe(true);
    expect(canShipSailRoute('19', 500)).toBe(false);
  });

  test('regional and ocean hulls have different route limits', () => {
    expect(canShipSailRoute('6', 800)).toBe(true);
    expect(canShipSailRoute('6', 1000)).toBe(false);
    expect(canShipSailRoute('11', 1500)).toBe(true);
  });

  test('warships and merchant ships retain distinct roles', () => {
    expect(getShipCapabilities('15').role).toBe('warship');
    expect(getShipCapabilities('10').role).toBe('merchant');
    expect(getShipCapabilities('7').role).toBe('explorer');
  });
});
