import { describe, expect, it } from 'vitest';

import {
  getTransportTravelDays,
  simulateTransportQuarter,
  TRANSPORT_QUARTER_DAYS,
} from './transportSimulation';

describe('shared transport simulation', () => {
  it('converts sea distance and ship speed into whole travel days', () => {
    expect(getTransportTravelDays(240, 10)).toBe(1);
    expect(getTransportTravelDays(480, 10)).toBe(2);
    expect(getTransportTravelDays(0, 10)).toBe(Number.POSITIVE_INFINITY);
  });

  it('allows a ship to complete multiple round trips in one 90-day quarter', () => {
    const result = simulateTransportQuarter(
      [{
        id: 'player',
        name: '玩家公司',
        homeCityId: 'A',
        destinationCityId: 'B',
        cash: 1000,
        ships: [{
          id: 'ship-1',
          capacity: 12,
          speedKnots: 10,
          operatingCostPerNauticalMile: 0.01,
        }],
      }],
      [
        { id: 'A', passengerDemand: 2, freightDemand: 4, passengerFarePerPerson: 100, freightFarePerUnit: 10 },
        { id: 'B', passengerDemand: 2, freightDemand: 4, passengerFarePerPerson: 100, freightFarePerUnit: 10 },
      ],
      (from, to) => from === to ? undefined : 240,
    );

    const report = result.reports[0];
    expect(report.completedLegs).toBe(TRANSPORT_QUARTER_DAYS);
    expect(report.completedRoundTrips).toBe(TRANSPORT_QUARTER_DAYS / 2);
    expect(report.passengers).toBe(4);
    expect(report.freightUnits).toBe(8);
    expect(report.shipsAtSea).toBe(0);
    expect(report.closingCash).toBeCloseTo(1000 + report.profit, 8);
  });

  it('uses one shared city-demand pool for player and AI companies', () => {
    const companies = ['player', 'rival'].map((id) => ({
      id,
      name: id,
      homeCityId: 'A',
      destinationCityId: 'B',
      cash: 0,
      ships: [{
        id: `${id}-ship`,
        capacity: 8,
        speedKnots: 10,
        operatingCostPerNauticalMile: 0,
      }],
    }));
    const result = simulateTransportQuarter(
      companies,
      [
        { id: 'A', passengerDemand: 1, freightDemand: 0, passengerFarePerPerson: 50, freightFarePerUnit: 0 },
        { id: 'B', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 50, freightFarePerUnit: 0 },
      ],
      () => 240,
      1,
    );

    expect(result.reports[0].passengers).toBe(1);
    expect(result.reports[1].passengers).toBe(0);
    expect(result.remainingRouteDemand['A:B'].passengers).toBe(0);
  });

  it('does not count a repositioning leg to base as a completed round trip', () => {
    const result = simulateTransportQuarter(
      [{
        id: 'player',
        name: '玩家公司',
        homeCityId: 'A',
        destinationCityId: 'B',
        cash: 0,
        ships: [{
          id: 'ship-1',
          capacity: 4,
          speedKnots: 10,
          operatingCostPerNauticalMile: 0,
          currentCityId: 'C',
          destinationCityId: 'B',
          targetCityId: 'A',
        }],
      }],
      [
        { id: 'A', passengerDemand: 1, freightDemand: 0, passengerFarePerPerson: 10, freightFarePerUnit: 0 },
        { id: 'B', passengerDemand: 1, freightDemand: 0, passengerFarePerPerson: 10, freightFarePerUnit: 0 },
        { id: 'C', passengerDemand: 1, freightDemand: 0, passengerFarePerPerson: 10, freightFarePerUnit: 0 },
      ],
      () => 240,
      1,
    );

    expect(result.reports[0].completedLegs).toBe(1);
    expect(result.reports[0].completedRoundTrips).toBe(0);
    expect(result.reports[0].passengers).toBe(0);
    expect(result.reports[0].freightUnits).toBe(0);
    expect(result.reports[0].legs[0].completedRoundTrip).toBe(false);
    expect(result.remainingRouteDemand['C:A']).toBeUndefined();
  });

  it('reserves demand for a voyage that continues into the next quarter', () => {
    const company = {
      id: 'player',
      name: '玩家公司',
      homeCityId: 'A',
      destinationCityId: 'B',
      cash: 0,
      ships: [{
        id: 'ship-1',
        capacity: 4,
        speedKnots: 10,
        operatingCostPerNauticalMile: 0,
        destinationCityId: 'B',
      }],
    };
    const cities = [
      { id: 'A', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 0, freightFarePerUnit: 0 },
      { id: 'B', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 0, freightFarePerUnit: 0 },
    ];
    const options = {
      getRouteDemand: () => ({ passengers: 1, freight: 0 }),
      getRouteFares: () => ({ passengerFarePerPerson: 50, freightFarePerUnit: 0 }),
      getOperatingCost: () => 0,
    };

    const firstQuarter = simulateTransportQuarter(
      [company],
      cities,
      () => 2400,
      5,
      options,
    );
    expect(firstQuarter.reports[0].revenue).toBe(0);
    expect(firstQuarter.remainingRouteDemand['A:B'].passengers).toBe(0);
    expect(firstQuarter.companies[0].ships[0].passengersOnboard).toBe(1);

    const secondQuarter = simulateTransportQuarter(
      firstQuarter.companies,
      cities,
      () => 2400,
      5,
      options,
    );
    expect(secondQuarter.reports[0].passengers).toBe(1);
    expect(secondQuarter.reports[0].revenue).toBe(50);
    expect(secondQuarter.companies[0].ships[0].passengersOnboard).toBeUndefined();
  });

  it('uses the same route demand, fare, and cost callbacks for every company', () => {
    const companies = ['player', 'rival'].map((id) => ({
      id,
      name: id,
      homeCityId: 'A',
      destinationCityId: 'B',
      cash: 0,
      ships: [{
        id: `${id}-ship`,
        capacity: 8,
        speedKnots: 10,
        operatingCostPerNauticalMile: 0,
      }],
    }));
    const result = simulateTransportQuarter(
      companies,
      [
        { id: 'A', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 0, freightFarePerUnit: 0 },
        { id: 'B', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 0, freightFarePerUnit: 0 },
      ],
      () => 240,
      1,
      {
        getRouteDemand: () => ({ passengers: 1, freight: 2 }),
        getRouteFares: () => ({ passengerFarePerPerson: 50, freightFarePerUnit: 10 }),
        getOperatingCost: (_company, _ship, _from, _to, _distance, passengers) => passengers * 5,
      },
    );

    expect(result.reports[0].revenue).toBe(70);
    expect(result.reports[0].operatingCost).toBe(5);
    expect(result.reports[0].profit).toBe(65);
    expect(result.reports[1].revenue).toBe(0);
    expect(result.reports[1].operatingCost).toBe(0);
  });

  it('keeps demand for different destinations independent', () => {
    const result = simulateTransportQuarter(
      [{
        id: 'player',
        name: '玩家公司',
        homeCityId: 'A',
        destinationCityId: 'B',
        cash: 0,
        ships: [
          {
            id: 'ship-1',
            capacity: 4,
            speedKnots: 10,
            operatingCostPerNauticalMile: 0,
            destinationCityId: 'B',
          },
          {
            id: 'ship-2',
            capacity: 4,
            speedKnots: 10,
            operatingCostPerNauticalMile: 0,
            destinationCityId: 'C',
          },
        ],
      }],
      [
        { id: 'A', passengerDemand: 8, freightDemand: 8, passengerFarePerPerson: 10, freightFarePerUnit: 10 },
        { id: 'B', passengerDemand: 8, freightDemand: 8, passengerFarePerPerson: 10, freightFarePerUnit: 10 },
        { id: 'C', passengerDemand: 8, freightDemand: 8, passengerFarePerPerson: 10, freightFarePerUnit: 10 },
      ],
      () => 240,
      1,
    );

    expect(result.remainingRouteDemand['A:B'].passengers).toBe(7);
    expect(result.remainingRouteDemand['A:C'].passengers).toBe(7);
  });
});
