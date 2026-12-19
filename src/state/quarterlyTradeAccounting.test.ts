import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./updateInterface', () => ({ default: { general: vi.fn() } }));

const values = new Map<string, string>();

beforeEach(() => {
  vi.resetModules();
  values.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  });
});

describe('player quarterly transport accounting', () => {
  it('counts each completed voyage report once across consecutive quarters', async () => {
    const { default: state } = await import('./state');
    const { createQuarterlyTradeReport } = await import('./actionsPort');

    state.timePassed = 90 * 1440;
    state.tradeReports = [{
      shipName: '測試船',
      operationMode: 'direct',
      destinationName: '倫敦',
      purchaseCost: 20,
      revenue: 100,
      profit: 80,
      completedAt: state.timePassed,
      completedRoundTrips: 1,
      passengerCount: 4,
      passengerRevenue: 80,
      passengerDeliveredAt: state.timePassed,
      freightUnits: 2,
      outboundRevenue: 100,
      outboundSettledAt: state.timePassed,
      outboundFreightUnits: 2,
    }];
    state.tradeVoyages = [];
    state.quarterlyTradeReports = [];
    state.playerFleetPurchaseCostThisQuarter = 0;
    state.worldNews = [];

    createQuarterlyTradeReport();

    expect(state.quarterlyTradeReports[0].revenue).toBe(100);
    expect(state.quarterlyTradeReports[0].purchaseCost).toBe(20);
    expect(state.quarterlyTradeReports[0].profit).toBe(80);
    expect(state.quarterlyTradeReports[0].passengerCount).toBe(4);
    expect(state.quarterlyTradeReports[0].freightUnits).toBe(2);

    state.timePassed = 180 * 1440;
    createQuarterlyTradeReport();

    expect(state.quarterlyTradeReports[0].revenue).toBe(0);
    expect(state.quarterlyTradeReports[0].purchaseCost).toBe(0);
    expect(state.quarterlyTradeReports[0].profit).toBe(0);
    expect(state.quarterlyTradeReports[0].passengerCount).toBe(0);
    expect(state.quarterlyTradeReports[0].freightUnits).toBe(0);
  });

  it('recognizes only the return portion when the outbound leg was settled earlier', async () => {
    const { default: state } = await import('./state');
    const { createQuarterlyTradeReport } = await import('./actionsPort');

    const firstQuarterEnd = 90 * 1440;
    state.timePassed = firstQuarterEnd;
    state.quarterlyTradeReports = [{
      quarter: 1,
      generatedAt: firstQuarterEnd,
      completedVoyages: 0,
      purchaseCost: 0,
      fleetPurchaseCost: 0,
      subsidiaryCost: 0,
      revenue: 40,
      profit: 40,
      eventLoss: 0,
      scheduledShipCount: 0,
      shipsAtSea: 0,
      passengerCount: 0,
      passengerRevenue: 0,
      freightUnits: 0,
      passengersInTransit: 0,
      freightInTransit: 0,
      worldNews: [],
    }];
    state.tradeReports = [{
      shipName: '測試船',
      operationMode: 'direct',
      destinationName: '倫敦',
      purchaseCost: 15,
      revenue: 100,
      profit: 85,
      completedAt: firstQuarterEnd + 1,
      completedRoundTrips: 1,
      outboundRevenue: 40,
      outboundSettledAt: firstQuarterEnd,
      outboundFreightUnits: 1,
      freightUnits: 3,
      returnFreightUnits: 2,
    }];
    state.tradeVoyages = [];
    state.playerFleetPurchaseCostThisQuarter = 0;
    state.worldNews = [];
    state.timePassed = firstQuarterEnd + 90 * 1440;

    createQuarterlyTradeReport();

    expect(state.quarterlyTradeReports[0].revenue).toBe(60);
    expect(state.quarterlyTradeReports[0].freightUnits).toBe(2);
    expect(state.quarterlyTradeReports[0].purchaseCost).toBe(15);
    expect(state.quarterlyTradeReports[0].profit).toBe(45);
  });
});
