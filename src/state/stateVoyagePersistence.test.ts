import { beforeEach, describe, expect, test, vi } from 'vitest';

const values = new Map<string, string>();

const localStorageMock = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => {
    values.set(key, value);
  },
};

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { localStorage: localStorageMock });
  values.clear();
});

describe('in-flight voyage persistence', () => {
  test('restores remaining days, onboard passengers, costs and staged routes', async () => {
    const { default: state, saveState } = await import('./state');

    state.fleets['1'].ships = [{
      id: '6',
      name: '探索者',
      crew: 10,
      cargo: [],
      durability: 30,
      operationMode: 'direct',
      portId: '1',
    }];
    state.tradeVoyages = [{
      shipNumber: 0,
      originPortId: '1',
      destinationPortId: '30',
      status: 'outbound',
      elapsedDays: 80,
      travelDays: 100,
      daysRemaining: 20,
      passengersOnboard: 7,
      freightOnboard: 4,
      passengerFareOnboard: 350,
      freightFareOnboard: 180,
      operatingCostOnboard: 42,
      eventLossOnboard: 15,
      eventNameOnboard: '暴風雨',
      purchaseCost: 0,
      revenue: 0,
    }];
    state.pendingTradeDispatches = { '0': '14' };

    expect(saveState()).toBe(true);

    vi.resetModules();
    const { default: restored } = await import('./state');

    expect(restored.tradeVoyages).toHaveLength(1);
    expect(restored.tradeVoyages[0]).toMatchObject({
      shipNumber: 0,
      originPortId: '1',
      destinationPortId: '30',
      status: 'outbound',
      elapsedDays: 80,
      travelDays: 100,
      daysRemaining: 20,
      passengersOnboard: 7,
      freightOnboard: 4,
      passengerFareOnboard: 350,
      freightFareOnboard: 180,
      operatingCostOnboard: 42,
      eventLossOnboard: 15,
      eventNameOnboard: '暴風雨',
    });
    expect(restored.pendingTradeDispatches).toEqual({ '0': '14' });
    expect(restored.fleets['1'].ships[0]).toMatchObject({
      id: '6',
      name: '探索者',
      portId: '1',
    });
  });
});
