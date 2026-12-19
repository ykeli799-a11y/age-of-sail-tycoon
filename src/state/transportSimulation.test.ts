import { describe, expect, it } from 'vitest';

import {
  getTransportTravelDays,
  getTransportOperatingCost,
  simulateTransportQuarter,
  TRANSPORT_QUARTER_DAYS,
  getRouteDemandHistoryMultiplier,
  updateRouteDemandHistory,
  type TransportRouteDemandHistory,
} from './transportSimulation';

describe('shared transport simulation', () => {
  it('reduces shared route demand after repeated quarterly service and recovers after a break', () => {
    const firstQuarter = updateRouteDemandHistory({}, {
      'A:B': { passengers: 20, freight: 12 },
    }, 1);
    expect(getRouteDemandHistoryMultiplier(firstQuarter, 'A:B', 1)).toBe(1);
    expect(getRouteDemandHistoryMultiplier(firstQuarter, 'A:B', 2)).toBe(0.95);

    const secondQuarter = updateRouteDemandHistory(firstQuarter, {
      'A:B': { passengers: 18, freight: 10 },
    }, 2);
    expect(secondQuarter['A:B'].consecutiveQuarters).toBe(2);
    expect(getRouteDemandHistoryMultiplier(secondQuarter, 'A:B', 3)).toBe(0.9);
    expect(getRouteDemandHistoryMultiplier(secondQuarter, 'A:B', 4)).toBe(1);
  });

  it('tracks demand saturation independently for each travel direction and caps the decline', () => {
    let history: TransportRouteDemandHistory = {};
    for (let quarter = 1; quarter <= 12; quarter += 1) {
      history = updateRouteDemandHistory(history, {
        'A:B': { passengers: 10, freight: 5 },
      }, quarter);
    }

    expect(getRouteDemandHistoryMultiplier(history, 'A:B', 13)).toBe(0.65);
    expect(getRouteDemandHistoryMultiplier(history, 'B:A', 13)).toBe(1);
  });

  it('converts sea distance and ship speed into whole travel days', () => {
    expect(getTransportTravelDays(240, 10)).toBe(1);
    expect(getTransportTravelDays(480, 10)).toBe(2);
    expect(getTransportTravelDays(0, 10)).toBe(Number.POSITIVE_INFINITY);
  });

  it('charges freight operating cost in proportion to occupied hold capacity', () => {
    expect(getTransportOperatingCost(100, 0, 4)).toBeCloseTo(0.3, 8);
    expect(getTransportOperatingCost(100, 1, 0)).toBeCloseTo(0.3, 8);
    expect(getTransportOperatingCost(100, 1, 4)).toBeCloseTo(0.6, 8);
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

  it('shares one directed route demand pool across multiple ships and accounts for each load once', () => {
    const result = simulateTransportQuarter(
      [{
        id: 'player',
        name: '玩家公司',
        homeCityId: 'A',
        destinationCityId: 'B',
        cash: 100,
        ships: [
          {
            id: 'ship-1',
            capacity: 8,
            speedKnots: 10,
            operatingCostPerNauticalMile: 0,
            destinationCityId: 'B',
          },
          {
            id: 'ship-2',
            capacity: 8,
            speedKnots: 10,
            operatingCostPerNauticalMile: 0,
            destinationCityId: 'B',
          },
        ],
      }],
      [
        { id: 'A', passengerDemand: 3, freightDemand: 8, passengerFarePerPerson: 50, freightFarePerUnit: 10 },
        { id: 'B', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 50, freightFarePerUnit: 10 },
      ],
      () => 240,
      1,
      {
        getRouteDemand: (from, to) => from.id === 'A' && to.id === 'B'
          ? { passengers: 3, freight: 8 }
          : { passengers: 0, freight: 0 },
        getRouteFares: () => ({ passengerFarePerPerson: 50, freightFarePerUnit: 10 }),
        getOperatingCost: (_company, _ship, _from, _to, _distance, passengers, freight) =>
          passengers * 2 + freight,
      },
    );

    const report = result.reports[0];
    expect(report.passengers).toBe(3);
    expect(report.freightUnits).toBe(4);
    expect(report.revenue).toBe(190);
    expect(report.operatingCost).toBe(10);
    expect(report.profit).toBe(180);
    expect(report.closingCash).toBe(280);
    expect(result.remainingRouteDemand['A:B']).toEqual({ passengers: 0, freight: 4 });
    expect(result.routeDemandServed['A:B']).toEqual({ passengers: 3, freight: 4 });
    expect(report.legs).toHaveLength(2);
    expect(report.legs.reduce((sum, leg) => sum + leg.revenue, 0)).toBe(190);
    expect(report.legs.reduce((sum, leg) => sum + leg.operatingCost, 0)).toBe(10);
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
      getOperatingCost: () => 20,
    };

    const firstQuarter = simulateTransportQuarter(
      [company],
      cities,
      () => 2400,
      5,
      options,
    );
    expect(firstQuarter.reports[0].revenue).toBe(0);
    expect(firstQuarter.reports[0].operatingCost).toBe(0);
    expect(firstQuarter.reports[0].closingCash).toBe(0);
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
    expect(secondQuarter.reports[0].operatingCost).toBe(20);
    expect(secondQuarter.reports[0].profit).toBe(30);
    expect(secondQuarter.reports[0].closingCash).toBe(30);
    expect(secondQuarter.companies[0].cash).toBe(30);
    expect(secondQuarter.companies[0].ships[0].passengersOnboard).toBeUndefined();

    // The return leg starts only after arrival and must settle its own load
    // once, without replaying the outbound passengers or revenue.
    const thirdQuarter = simulateTransportQuarter(
      secondQuarter.companies,
      cities,
      () => 2400,
      10,
      options,
    );
    expect(thirdQuarter.reports[0].passengers).toBe(2);
    expect(thirdQuarter.reports[0].revenue).toBe(80);
    expect(thirdQuarter.reports[0].operatingCost).toBe(12);
    expect(thirdQuarter.reports[0].profit).toBe(68);
    expect(thirdQuarter.reports[0].closingCash).toBe(136);
    expect(thirdQuarter.companies[0].ships[0].passengersOnboard).toBeUndefined();
  });

  it('prices the same destination from each company\'s own headquarters', () => {
    const companies = [
      { id: 'company-a', name: 'Company A', homeCityId: 'A' },
      { id: 'company-c', name: 'Company C', homeCityId: 'C' },
    ].map((company) => ({
      ...company,
      destinationCityId: 'B',
      cash: 0,
      ships: [{
        id: `${company.id}-ship`,
        capacity: 4,
        speedKnots: 10,
        operatingCostPerNauticalMile: 0,
      }],
    }));
    const result = simulateTransportQuarter(
      companies,
      ['A', 'B', 'C'].map((id) => ({
        id,
        passengerDemand: 1,
        freightDemand: 0,
        passengerFarePerPerson: 0,
        freightFarePerUnit: 0,
      })),
      () => 240,
      1,
      {
        getRouteDemand: () => ({ passengers: 1, freight: 0 }),
        getRouteFares: (company) => ({
          passengerFarePerPerson: company.homeCityId === 'A' ? 20 : 50,
          freightFarePerUnit: 0,
        }),
        getOperatingCost: () => 0,
      },
    );

    const companyA = result.reports.find((report) => report.companyId === 'company-a');
    const companyC = result.reports.find((report) => report.companyId === 'company-c');
    expect(companyA?.revenue).toBe(20);
    expect(companyC?.revenue).toBe(50);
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

  it('uses weapons against combat hazards and durability against storms', () => {
    const simulateHazard = (
      durability: number,
      weapons: number,
      type: 'combat' | 'weather',
      randomValue: number,
    ) => simulateTransportQuarter(
      [{
        id: 'player',
        name: '玩家公司',
        homeCityId: 'A',
        destinationCityId: 'B',
        cash: 0,
        ships: [{
          id: 'ship-1',
          capacity: 40,
          speedKnots: 10,
          operatingCostPerNauticalMile: 0,
          durability,
          weapons,
        }],
      }],
      [
        { id: 'A', passengerDemand: 10, freightDemand: 0, passengerFarePerPerson: 10, freightFarePerUnit: 0 },
        { id: 'B', passengerDemand: 10, freightDemand: 0, passengerFarePerPerson: 10, freightFarePerUnit: 0 },
      ],
      () => 240,
      1,
      {
        getRouteDemand: () => ({ passengers: 10, freight: 0 }),
        getRouteFares: () => ({ passengerFarePerPerson: 10, freightFarePerUnit: 0 }),
        getOperatingCost: () => 0,
        getHazard: () => ({
          name: type === 'combat' ? '海盜襲擊' : '猛烈風暴',
          type,
          probability: 1,
          lossRate: 0.2,
        }),
        random: () => randomValue,
      },
    );

    const unarmed = simulateHazard(0, 0, 'combat', 0.5);
    const armed = simulateHazard(0, 40, 'combat', 0.5);
    const fragile = simulateHazard(0, 0, 'weather', 0.4);
    const durable = simulateHazard(100, 0, 'weather', 0.4);

    expect(unarmed.reports[0].eventLoss).toBe(20);
    expect(unarmed.reports[0].passengers).toBe(8);
    expect(unarmed.reports[0].revenue).toBe(80);
    expect(unarmed.reports[0].operatingCost).toBe(0);
    expect(unarmed.reports[0].profit).toBe(80);
    expect(unarmed.reports[0].closingCash).toBe(80);
    expect(unarmed.reports[0].legs[0].eventName).toBe('海盜襲擊');
    expect(armed.reports[0].eventLoss).toBe(0);
    expect(armed.reports[0].passengers).toBe(10);
    expect(armed.reports[0].revenue).toBe(100);
    expect(armed.reports[0].profit).toBe(100);
    expect(fragile.reports[0].eventLoss).toBe(20);
    expect(durable.reports[0].eventLoss).toBe(10);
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

  it('makes ship speed affect completed voyages while preserving cash reconciliation', () => {
    const simulate = (speedKnots: number) => simulateTransportQuarter(
      [{
        id: 'company',
        name: '測試公司',
        homeCityId: 'A',
        destinationCityId: 'B',
        cash: 500,
        ships: [{
          id: 'ship-1',
          capacity: 4,
          speedKnots,
          operatingCostPerNauticalMile: 0,
        }],
      }],
      [
        { id: 'A', passengerDemand: 100, freightDemand: 0, passengerFarePerPerson: 10, freightFarePerUnit: 0 },
        { id: 'B', passengerDemand: 100, freightDemand: 0, passengerFarePerPerson: 10, freightFarePerUnit: 0 },
      ],
      () => 2400,
      90,
      {
        getRouteDemand: () => ({ passengers: 100, freight: 0 }),
        getRouteFares: () => ({ passengerFarePerPerson: 10, freightFarePerUnit: 0 }),
        getOperatingCost: () => 5,
      },
    );

    const fast = simulate(10).reports[0];
    const slow = simulate(5).reports[0];

    expect(fast.completedLegs).toBe(9);
    expect(slow.completedLegs).toBe(4);
    expect(fast.completedRoundTrips).toBe(4);
    expect(slow.completedRoundTrips).toBe(2);
    expect(fast.revenue).toBe(fast.passengers * 10);
    expect(fast.profit).toBe(fast.revenue - fast.operatingCost);
    expect(fast.closingCash).toBe(500 + fast.profit);
    expect(slow.closingCash).toBe(500 + slow.profit);
  });


  it('preserves onboard cargo and rolls a voyage hazard only once across quarters', () => {
    let randomCalls = 0;
    let demandCalls = 0;
    const company = {
      id: 'player',
      name: '玩家公司',
      homeCityId: 'A',
      destinationCityId: 'B',
      cash: 0,
      ships: [{
        id: 'ship-1',
        capacity: 8,
        speedKnots: 5,
        operatingCostPerNauticalMile: 0,
      }],
    };
    const cities = [
      { id: 'A', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 0, freightFarePerUnit: 0 },
      { id: 'B', passengerDemand: 0, freightDemand: 0, passengerFarePerPerson: 0, freightFarePerUnit: 0 },
    ];
    const options = {
      getRouteDemand: () => {
        demandCalls += 1;
        return { passengers: 2, freight: 0 };
      },
      getRouteFares: () => ({ passengerFarePerPerson: 40, freightFarePerUnit: 0 }),
      getOperatingCost: () => 12,
      getHazard: () => ({
        name: '航程風暴',
        type: 'weather' as const,
        probability: 1,
        lossRate: 0,
      }),
      random: () => {
        randomCalls += 1;
        return 0;
      },
    };

    const firstQuarter = simulateTransportQuarter(
      [company],
      cities,
      () => 2400,
      10,
      options,
    );
    expect(firstQuarter.reports[0].passengersInTransit).toBe(2);
    expect(firstQuarter.companies[0].ships[0].daysRemaining).toBe(10);
    expect(randomCalls).toBe(1);
    expect(demandCalls).toBe(1);

    const secondQuarter = simulateTransportQuarter(
      firstQuarter.companies,
      cities,
      () => 2400,
      10,
      options,
    );
    expect(secondQuarter.reports[0].passengers).toBe(2);
    expect(secondQuarter.reports[0].revenue).toBe(80);
    expect(secondQuarter.reports[0].operatingCost).toBe(12);
    expect(secondQuarter.reports[0].profit).toBe(68);
    expect(secondQuarter.reports[0].closingCash).toBe(68);
    expect(randomCalls).toBe(1);
    expect(demandCalls).toBe(1);
  });

});
