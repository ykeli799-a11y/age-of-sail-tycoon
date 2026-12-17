import { describe, expect, it } from 'vitest';
import { shipData } from '../data/shipData';
import { getFreightTransportQuote } from './freightTransport';
import state from './state';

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


  it('keeps freight demand directional from origin industry to destination economy', () => {
    const lisbonToSeville = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: '4',
    });
    const sevilleToLisbon = getFreightTransportQuote({
      originPortId: '2',
      destinationPortId: '1',
      routeLength: 100,
      shipId: '4',
    });

    expect(lisbonToSeville?.demandUnits).toBe(77);
    expect(sevilleToLisbon?.demandUnits).toBe(79);
    expect(sevilleToLisbon?.demandUnits).toBeGreaterThan(lisbonToSeville?.demandUnits ?? 0);
  });

  it('applies local and regional event effects to freight demand at both ports', () => {
    const previousEvents = state.worldEvents;
    const previousTime = state.timePassed;
    state.timePassed = 0;
    state.worldEvents = [{
      id: 'festival-test',
      type: 'festival',
      title: 'Festival',
      description: 'Test event',
      scope: 'city',
      portId: '1',
      startedDay: 0,
      endsDay: 10,
      priceMultiplier: 1,
      stockMultiplier: 1,
    }];

    const festivalQuote = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: '4',
    });
    expect(festivalQuote?.eventMultiplier).toBeCloseTo(Math.sqrt(1.45));
    expect(festivalQuote?.demandUnits).toBe(93);

    state.worldEvents = [{
      id: 'disease-test',
      type: 'disease',
      title: 'Disease',
      description: 'Test event',
      scope: 'city',
      portId: '2',
      startedDay: 0,
      endsDay: 10,
      priceMultiplier: 1,
      stockMultiplier: 1,
    }];
    const diseaseQuote = getFreightTransportQuote({
      originPortId: '1',
      destinationPortId: '2',
      routeLength: 100,
      shipId: '4',
    });
    expect(diseaseQuote?.eventMultiplier).toBeCloseTo(Math.sqrt(0.55));
    expect(diseaseQuote?.demandUnits).toBe(57);

    state.worldEvents = previousEvents;
    state.timePassed = previousTime;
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
