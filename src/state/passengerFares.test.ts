import { describe, expect, it } from 'vitest';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';

describe('getPassengerFareQuote', () => {
  const quote = (seaRouteDistance: number, companyHomePortId = '1') =>
    getPassengerFareQuote({
      companyHomePortId,
      destinationPortId: '30',
      seaRouteDistance,
    });

  it('raises fares as the sea route gets farther from each company home port', () => {
    expect(quote(100).farePerPassenger).toBe(20);
    expect(quote(400).farePerPassenger).toBe(30);
    expect(quote(900).farePerPassenger).toBe(44);
    expect(quote(1500).farePerPassenger).toBe(60);
  });

  it('keeps the headquarters attached to the company making the quote', () => {
    expect(quote(400, '2').companyHomePortId).toBe('2');
    expect(quote(400, '30').companyHomePortId).toBe('30');
  });

  it('applies demand and event modifiers after distance pricing', () => {
    const result = getPassengerFareQuote({
      companyHomePortId: '14',
      destinationPortId: '3',
      seaRouteDistance: 900,
      demandMultiplier: 1.5,
      eventMultiplier: 1.2,
    });
    expect(result.farePerPassenger).toBe(79);
  });

  it('applies a passenger event fare modifier only once', () => {
    const result = getPassengerFareQuote({
      companyHomePortId: '14',
      destinationPortId: '3',
      seaRouteDistance: 900,
      demandMultiplier: 1,
      eventMultiplier: 1.5,
    });
    expect(result.farePerPassenger).toBe(66);
  });

  it('rejects missing ports and invalid distances', () => {
    expect(() => getPassengerFareQuote({
      companyHomePortId: '',
      destinationPortId: '3',
      seaRouteDistance: 100,
    })).toThrow();
    expect(() => quote(Number.NaN)).toThrow();
    expect(() => quote(-1)).toThrow();
  });
});

describe('getPassengerDemand', () => {
  it('uses both port economies to estimate a shared market demand', () => {
    const demand = getPassengerDemand(780, 770);
    expect(demand.baseDemand).toBe(34);
    expect(demand.demand).toBe(34);
    expect(demand.demandMultiplier).toBe(1);
  });

  it('creates stronger inbound demand toward a more commercial destination', () => {\n    const towardMajorCity = getPassengerDemand(200, 800);\n    const awayFromMajorCity = getPassengerDemand(800, 200);\n\n    expect(towardMajorCity.demand).toBe(26);\n    expect(awayFromMajorCity.demand).toBe(18);\n    expect(towardMajorCity.demand).toBeGreaterThan(awayFromMajorCity.demand);\n  });\n\n  it('raises and lowers demand with local world-event effects', () => {
    expect(getPassengerDemand(500, 500, 1.5).demand).toBe(33);
    expect(getPassengerDemand(500, 500, 0.5).demand).toBe(11);
  });

  it('rejects invalid port economy values', () => {
    expect(() => getPassengerDemand(-1, 200)).toThrow();
    expect(() => getPassengerDemand(200, Number.NaN)).toThrow();
  });
});
