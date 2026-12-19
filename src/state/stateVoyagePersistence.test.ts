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

  test('restores AI fleet voyages, onboard loads and route performance', async () => {
    const { default: state, saveState } = await import('./state');
    const company = state.aiCompanies[0];
    company.fleetShipIds = ['rival-ship-1'];
    company.fleetVoyages = [{
      shipIndex: 0,
      shipId: 'rival-ship-1',
      destinationPortId: '30',
      status: 'outbound',
      remainingDays: 23,
      returnDays: 41,
      passengersOnboard: 9,
      freightOnboard: 6,
      passengerFareOnboard: 450,
      freightFareOnboard: 240,
      operatingCostOnboard: 55,
      eventLossOnboard: 20,
      eventNameOnboard: '海盜襲擊',
      passengerCount: 9,
      passengerFare: 50,
      passengerCost: 12,
      cargo: [{ goodId: 'grain', quantity: 6 }],
      cargoPurchaseCost: 90,
      returnPassengerCount: 4,
      returnPassengerFare: 35,
      returnPassengerCost: 8,
      returnCargo: [],
      returnCargoPurchaseCost: 0,
    }];
    company.passengerRouteProfit = { '2-30': 1250 };

    expect(saveState()).toBe(true);

    vi.resetModules();
    const { default: restored } = await import('./state');
    const restoredCompany = restored.aiCompanies.find((item) => item.id === company.id);

    expect(restoredCompany).toBeDefined();
    expect(restoredCompany?.fleetShipIds).toEqual(['rival-ship-1']);
    expect(restoredCompany?.fleetVoyages).toHaveLength(1);
    expect(restoredCompany?.fleetVoyages[0]).toMatchObject({
      shipIndex: 0,
      shipId: 'rival-ship-1',
      destinationPortId: '30',
      status: 'outbound',
      remainingDays: 23,
      returnDays: 41,
      passengersOnboard: 9,
      freightOnboard: 6,
      passengerFareOnboard: 450,
      freightFareOnboard: 240,
      operatingCostOnboard: 55,
      eventLossOnboard: 20,
      eventNameOnboard: '海盜襲擊',
      cargo: [{ goodId: 'grain', quantity: 6 }],
      returnPassengerCount: 4,
    });
    expect(restoredCompany?.passengerRouteProfit).toEqual({ '2-30': 1250 });
  });

});
