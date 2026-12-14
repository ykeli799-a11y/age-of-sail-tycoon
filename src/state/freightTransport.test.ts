import { describe, expect, it } from 'vitest';
import { shipData } from '../data/shipData';
import { getFreightTransportQuote } from './freightTransport';

describe('getFreightTransportQuote', () => {
  it('uses city industry and destination economy to create freight demand', () => {
    const lisbonToSeville = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: '1',
    });
    expect(lisbonToSeville?.demandUnits).toBe(77);
    expect(lisbonToSeville?.carriedUnits).toBe(45);
  });

  it('limits freight by each ship model capacity', () => {
    const small = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: '1',
    });
    const larger = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: '4',
    });
    expect(small?.carriedUnits).toBe(45);
    expect(larger?.carriedUnits).toBe(77);
    expect(larger?.revenue).toBeGreaterThan(small?.revenue ?? 0);
  });

  it('supports all 25 original ship models and respects each hold capacity', () => {
    expect(Object.keys(shipData)).toHaveLength(25);
    Object.entries(shipData).forEach(([shipId, ship]) => {
      const quote = getFreightTransportQuote({
        originPortId: '1',
        destinationPortId: '2',
        routeLength: 100,
        shipId,
      });
      expect(quote).toBeDefined();
      expect(quote?.shipCapacity).toBe(ship.capacity - ship.minimumCrew);
      expect(quote?.carriedUnits).toBeLessThanOrEqual(ship.capacity - ship.minimumCrew);
      expect(quote?.revenue).toBe((quote?.carriedUnits ?? 0) * (quote?.farePerUnit ?? 0));
    });
  });

  it('pays more for longer sea routes', () => {
    const short = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: '1',
    });
    const long = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 400,
      shipId: '1',
    });
    expect(long?.farePerUnit).toBeGreaterThan(short?.farePerUnit ?? 0);
    expect(long?.revenue).toBeGreaterThan(short?.revenue ?? 0);
  });

  it('rejects invalid or identical ports and unknown ship models', () => {
    expect(getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '1',
      routeLength: 100,
      shipId: '1',
    })).toBeUndefined();
    expect(getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 0,
      shipId: '1',
    })).toBeUndefined();
    expect(getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: 'missing',
    })).toBeUndefined();
  });
});
