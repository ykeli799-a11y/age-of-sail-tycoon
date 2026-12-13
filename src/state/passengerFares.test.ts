import { describe, expect, it } from 'vitest';
import { getPassengerFareQuote } from './passengerFares';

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
