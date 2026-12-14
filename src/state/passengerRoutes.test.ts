import { describe, expect, it } from 'vitest';
import { getPassengerRouteDistance } from './passengerRoutes';

describe('passenger route distance lookup', () => {
  it('uses the generated original-map sea distance in both directions', () => {
    const lisbonToSeville = getPassengerRouteDistance('1', '2');
    const sevilleToLisbon = getPassengerRouteDistance('2', '1');

    expect(lisbonToSeville).toBeGreaterThan(0);
    expect(sevilleToLisbon).toBe(lisbonToSeville);
  });

  it('does not invent routes outside the active 42-city region', () => {
    expect(getPassengerRouteDistance('1', '100')).toBeUndefined();
    expect(getPassengerRouteDistance('1', '1')).toBeUndefined();
  });
});
