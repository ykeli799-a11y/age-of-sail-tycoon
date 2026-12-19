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

describe('game save state', () => {
  test('starts a new game with a working capital and starter vessel', async () => {
    const { default: state } = await import('./state');

    expect(state.gold).toBe(180000);
    expect(state.fleets['1'].ships).toHaveLength(1);
    expect(state.fleets['1'].ships[0]).toMatchObject({
      id: '6',
      name: '探索者',
      portId: '1',
      crew: 10,
      operationMode: 'direct',
    });
  });

  test('restores an in-flight trade voyage after a page reload', async () => {
    const { default: state, saveState } = await import('./state');

    state.fleets['1'].ships = [];
    state.portId = null;
    state.tradeMapView = true;
    state.fleets['1'].position = { x: 840, y: 358 };
    state.fleets['1'].ships.push({
      id: '6',
      name: 'Hermes II',
      crew: 10,
      cargo: [{ type: 'silk', quantity: 12 }],
      durability: 80,
    });
    state.tradeVoyages.push({
      shipNumber: 0,
      originPortId: '1',
      destinationPortId: '2',
      status: 'outbound',
      elapsedDays: 3.25,
      travelDays: 12,
      purchaseCost: 3120,
      revenue: 0,
      passengerCount: 8,
      passengerFare: 30,
      passengerRevenue: 240,
      passengersDelivered: true,
      passengerDeliveredAt: 4320,
    });

    expect(saveState()).toBe(true);

    const saved = JSON.parse(values.get('savedState') || '{}') as {
      portId: string | null;
      tradeMapView: boolean;
      tradeVoyages: Array<{ elapsedDays: number; status: string }>;
      fleets: { '1': { ships: Array<{ name: string; cargo: Array<{ type: string; quantity: number }> }> } };
    };

    expect(saved.portId).toBeNull();
    expect(saved.tradeMapView).toBe(true);
    expect(saved.tradeVoyages[0]).toMatchObject({
      elapsedDays: 3.25,
      status: 'outbound',
    });
    expect(saved.fleets['1'].ships[0]).toMatchObject({
      name: 'Hermes II',
      cargo: [{ type: 'silk', quantity: 12 }],
    });

    vi.resetModules();
    const { default: restoredState } = await import('./state');

    // The company simulation keeps the world map as its main screen.
    expect(restoredState.portId).toBeNull();
    expect(restoredState.tradeMapView).toBe(true);
    expect(restoredState.tradeVoyages[0]).toMatchObject({
      shipNumber: 0,
      originPortId: '1',
      destinationPortId: '2',
      status: 'outbound',
      elapsedDays: 3.25,
      travelDays: 12,
      passengerCount: 8,
      passengerFare: 30,
      passengerRevenue: 240,
      passengersDelivered: true,
      passengerDeliveredAt: 4320,
    });
    expect(restoredState.fleets['1'].ships[0].cargo).toEqual([
      { type: 'silk', quantity: 12 },
    ]);
  });

  test('restores staged route changes after a reload and rejects malformed ship indexes', async () => {
    const { default: state, saveState } = await import('./state');

    state.pendingTradeDispatches = {
      '0': '2',
      '1': '14',
      invalid: '3',
      '2': 7 as unknown as string,
    };

    expect(saveState()).toBe(true);

    vi.resetModules();
    const { default: restoredState } = await import('./state');

    expect(restoredState.pendingTradeDispatches).toEqual({
      '0': '2',
      '1': '14',
    });
  });

  test('rejects supply ports while staging a quarterly transport route', async () => {
    const { regularPorts } = await import('../data/portData');
    const { stageTradeShipDispatch, getLastTradeDispatchError } = await import('./actionsPort');
    const { default: state } = await import('./state');

    const firstSupplyPortId = String(regularPorts.length + 1);
    expect(stageTradeShipDispatch(0, firstSupplyPortId)).toBe(false);
    expect(getLastTradeDispatchError()).toBe('補給港不支援船隊運輸。');
    expect(state.pendingTradeDispatches).toEqual({});
    expect(state.tradeVoyages).toEqual([]);
  });

  test('recovers when a saved fleet is incomplete', async () => {
    values.set(
      'savedState',
      JSON.stringify({
        portId: null,
        fleets: { '1': { ships: null } },
        tradeVoyages: [{ shipNumber: 0, travelDays: 0 }],
        quests: null,
        items: null,
        mates: null,
      }),
    );

    const { default: state } = await import('./state');

    expect(state.fleets['1'].position).toBeUndefined();
    expect(state.fleets['1'].ships).toEqual([]);
    expect(state.tradeVoyages).toEqual([]);
    expect(state.quests).toEqual([]);
    expect(state.items).toEqual([]);
    expect(state.mates).toEqual([]);
  });

  test('migrates quarterly reports that predate the world news field', async () => {
    values.set(
      'savedState',
      JSON.stringify({
        version: 2,
        portId: null,
        quarterlyTradeReports: [{
          quarter: 1,
          generatedAt: 90,
          completedVoyages: 3,
          purchaseCost: 100,
          fleetPurchaseCost: 0,
          revenue: 250,
          profit: 150,
          eventLoss: 0,
          scheduledShipCount: 0,
          shipsAtSea: 0,
          passengerCount: 4,
          passengerRevenue: 80,
          freightUnits: 5,
          passengersInTransit: 0,
          freightInTransit: 0,
        }],
      }),
    );

    const { default: state } = await import('./state');

    expect(state.quarterlyTradeReports).toHaveLength(1);
    expect(state.quarterlyTradeReports[0].quarter).toBe(1);
    expect(state.quarterlyTradeReports[0].worldNews).toEqual([]);
  });

  test('migrates older AI company saves with missing fleet and accounting fields', async () => {
    values.set(
      'savedState',
      JSON.stringify({
        version: 2,
        aiCompanies: [{
          id: 'legacy-rival',
          name: '舊商會',
          homePortId: '2',
          cash: 5000,
        }],
      }),
    );

    const { default: state } = await import('./state');
    const rival = state.aiCompanies[0];

    expect(rival).toMatchObject({
      id: 'legacy-rival',
      cash: 5000,
      completedVoyages: 0,
      totalRevenue: 0,
      totalProfit: 0,
      lastQuarterProfit: 0,
      passengersCarried: 0,
      passengerRevenue: 0,
      lastQuarterPassengerCount: 0,
      lastQuarterPassengerRevenue: 0,
      activeRoutes: [],
      activePassengerRoutes: [],
      activeFreightRoutes: [],
      fleetShipIds: [],
      fleetVoyages: [],
      passengerRouteProfit: {},
    });
  });

  test('starts safely when the stored save data is invalid JSON', async () => {
    values.set('savedState', '{invalid json');

    const { default: state } = await import('./state');

    expect(state.portId).toBeNull();
    expect(state.tradeVoyages).toEqual([]);
  });
});
