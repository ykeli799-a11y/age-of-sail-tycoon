import { SAVED_STATE_KEY, START_TIME_PASSED } from '../constants';
import { Provisions, fleets, Fleets } from '../game/world/fleets';
import type { Port } from '../game/port/port';
import type { World } from '../game/world/world';
import type { QuestId } from '../interface/quest/questData';
import type { Position } from '../types';
import { ItemId } from '../data/itemData';

export type Stage = 'world' | 'port' | 'building';

export type Velocity = {
  direction: number;
  speed: number;
};

export type ProvisionsType = {
  [key in Provisions]: number;
};

type UsedShipsAtPort = { [key: string]: UsedShips };
export type UsedShips = { [key: string]: string };

export type Role =
  number | 'firstMate' | 'bookKeeper' | 'chiefNavigator' | null;

type Mate = {
  sailorId: string;
  role: Role;
};

export interface TradeVoyage {
  shipNumber: number;
  originPortId: string;
  destinationPortId: string;
  status: 'outbound' | 'atDestination' | 'returning';
  elapsedDays: number;
  travelDays: number;
  purchaseCost: number;
  revenue: number;
  speedFactor?: number;
  windSpeed?: number;
  windDirection?: number;
  currentSpeed?: number;
  currentDirection?: number;
  weatherArea?: number;
  position?: Position;
  distanceTravelled?: number;
  routeLength?: number;
}

export interface TradeReport {
  shipName: string;
  operationMode?: 'direct' | 'scheduled';
  destinationName: string;
  purchaseCost: number;
  revenue: number;
  profit: number;
  completedAt: number;
}

export interface TradeConvoy {
  id: string;
  name: string;
  shipNumbers: number[];
  destinationPortId: string;
  operationMode: 'direct' | 'scheduled';
}

export interface TradeConvoyVoyage {
  convoyId: string;
  originPortId: string;
  destinationPortId: string;
  status: 'outbound' | 'atDestination' | 'returning';
  elapsedDays: number;
  travelDays: number;
  purchaseCost: number;
  revenue: number;
  windSpeed?: number;
  windDirection?: number;
  currentSpeed?: number;
  currentDirection?: number;
  weatherArea?: number;
  position?: Position;
  distanceTravelled?: number;
  routeLength?: number;
}

export interface QuarterlyTradeReport {
  quarter: number;
  generatedAt: number;
  completedVoyages: number;
  purchaseCost: number;
  revenue: number;
  profit: number;
  scheduledShipCount: number;
  shipsAtSea: number;
}

export interface State {
  portId: string | null;
  buildingId: string | null;
  timePassed: number;
  world: World;
  fleets: Fleets;
  seaArea: number | undefined;
  wind: Velocity;
  current: Velocity;
  playerFleet: Velocity;
  port: Port;
  dayAtSea: number;
  gold: number;
  quests: QuestId[];
  usedShipsAtPort: UsedShipsAtPort;
  savings: number;
  debt: number;
  items: ItemId[];
  mates: Mate[];
  tradeBasePortId: string | null;
  tradeMapView: boolean;
  tradeVoyages: TradeVoyage[];
  tradeConvoys: TradeConvoy[];
  tradeConvoyVoyages: TradeConvoyVoyage[];
  tradeReports: TradeReport[];
  quarterlyTradeReports: QuarterlyTradeReport[];
  tradeMarketStocks: Record<string, Record<string, { stock: number; capacity: number; specialty: boolean }>>;
  tradeInvestments: Record<string, number>;
}

type SavedState = Partial<
  Pick<
    State,
    | 'portId'
    | 'timePassed'
    | 'fleets'
    | 'dayAtSea'
    | 'gold'
    | 'quests'
    | 'usedShipsAtPort'
    | 'savings'
    | 'debt'
    | 'items'
    | 'mates'
    | 'tradeBasePortId'
    | 'tradeMapView'
    | 'tradeVoyages'
    | 'tradeConvoys'
    | 'tradeConvoyVoyages'
    | 'tradeReports'
    | 'quarterlyTradeReports'
    | 'tradeMarketStocks'
    | 'tradeInvestments'
    | 'seaArea'
    | 'wind'
    | 'current'
    | 'playerFleet'
  >
>;

const loadSavedState = (): SavedState => {
  try {
    const raw = window.localStorage.getItem(SAVED_STATE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const candidate = parsed as SavedState;
    const savedFleets =
      candidate.fleets && typeof candidate.fleets === 'object'
        ? candidate.fleets
        : {};
    const savedPlayerFleet = savedFleets['1'];
    const savedPosition = savedPlayerFleet?.position;
    const validPosition =
      savedPosition &&
      Number.isFinite(savedPosition.x) &&
      Number.isFinite(savedPosition.y)
        ? savedPosition
        : undefined;

    // A partially written or older save must never prevent the game from booting.
    const activeVoyages = Array.isArray(candidate.tradeVoyages)
      ? candidate.tradeVoyages.filter(
          (voyage) =>
            voyage &&
            typeof voyage === 'object' &&
            Number.isFinite(voyage.shipNumber) &&
            typeof voyage.destinationPortId === 'string' &&
            Number.isFinite(voyage.elapsedDays) &&
            Number.isFinite(voyage.travelDays) &&
            voyage.travelDays > 0,
        )
      : [];
    const restoredPortId =
      candidate.portId === null && activeVoyages.length > 0
        ? candidate.tradeBasePortId || activeVoyages[0].originPortId || '1'
        : candidate.portId;

    return {
      ...candidate,
      portId: restoredPortId,
      fleets: {
        ...fleets,
        ...savedFleets,
        '1': {
          position: validPosition,
          ships: Array.isArray(savedPlayerFleet?.ships)
            ? savedPlayerFleet.ships.map((ship, index) => ({
                ...ship,
                operationMode: ship.operationMode ?? (index < 3 ? 'direct' : 'scheduled'),
              }))
            : [],
        },
      },
      quests: Array.isArray(candidate.quests) ? candidate.quests : [],
      usedShipsAtPort:
        candidate.usedShipsAtPort &&
        typeof candidate.usedShipsAtPort === 'object'
          ? candidate.usedShipsAtPort
          : {},
      items: Array.isArray(candidate.items) ? candidate.items : [],
      mates: Array.isArray(candidate.mates) ? candidate.mates : [],
      tradeVoyages: activeVoyages,
      tradeConvoys: Array.isArray(candidate.tradeConvoys) ? candidate.tradeConvoys.filter((convoy) => convoy && typeof convoy.id === 'string' && Array.isArray(convoy.shipNumbers) && convoy.shipNumbers.length >= 2 && typeof convoy.destinationPortId === 'string') : [],
      tradeConvoyVoyages: Array.isArray(candidate.tradeConvoyVoyages) ? candidate.tradeConvoyVoyages.filter((voyage) => voyage && typeof voyage.convoyId === 'string' && typeof voyage.destinationPortId === 'string' && Number.isFinite(voyage.distanceTravelled ?? 0)) : [],
      tradeReports: Array.isArray(candidate.tradeReports)
        ? candidate.tradeReports
        : [],
      quarterlyTradeReports: Array.isArray(candidate.quarterlyTradeReports)
        ? candidate.quarterlyTradeReports
        : [],
      tradeMarketStocks:
        candidate.tradeMarketStocks &&
        typeof candidate.tradeMarketStocks === 'object' &&
        !Array.isArray(candidate.tradeMarketStocks)
          ? candidate.tradeMarketStocks
          : {},
      tradeInvestments:
        candidate.tradeInvestments &&
        typeof candidate.tradeInvestments === 'object' &&
        !Array.isArray(candidate.tradeInvestments)
          ? candidate.tradeInvestments
          : {},
    };
  } catch {
    return {};
  }
};

const savedState = loadSavedState();

const state = {
  timePassed: START_TIME_PASSED,
  fleets,
  dayAtSea: 0,
  gold: 0,
  quests: [] as QuestId[],
  usedShipsAtPort: {},
  savings: 0,
  debt: 0,
  items: [],
  tradeMapView: false,
  tradeVoyages: [],
  tradeConvoys: [],
  tradeConvoyVoyages: [],
  tradeReports: [],
  quarterlyTradeReports: [],
  tradeMarketStocks: {},
  tradeInvestments: {},
  mates: [
    {
      sailorId: '1',
      role: null,
    },
  ] as Mate[],
  ...savedState,
  // This trading simulation keeps the protagonist at Lisbon while dispatched
  // ships travel independently; ignore stale saves that used Seville as home.
  portId: '1',
  tradeBasePortId: '1',
  // Resume the destination market if a ship arrived and is waiting for return cargo.
  buildingId: savedState.tradeVoyages?.some(
    (voyage) => voyage.status === 'atDestination',
  )
    ? '1'
    : null,
} as State;

export const saveState = (): boolean => {
  // Do not let the old page's pagehide/autosave handlers recreate a save
  // after the player has requested a fresh game.
  if (window.sessionStorage?.getItem('restartGame') === '1') return true;

  const snapshot: SavedState = {
    portId: state.portId,
    timePassed: state.timePassed,
    fleets: state.fleets,
    dayAtSea: state.dayAtSea,
    gold: state.gold,
    quests: state.quests,
    usedShipsAtPort: state.usedShipsAtPort,
    savings: state.savings,
    debt: state.debt,
    items: state.items,
    mates: state.mates,
    tradeBasePortId: state.tradeBasePortId,
    tradeMapView: state.tradeMapView,
    tradeVoyages: state.tradeVoyages,
    tradeConvoys: state.tradeConvoys,
    tradeConvoyVoyages: state.tradeConvoyVoyages,
    tradeReports: state.tradeReports,
    quarterlyTradeReports: state.quarterlyTradeReports,
    tradeMarketStocks: state.tradeMarketStocks,
    tradeInvestments: state.tradeInvestments,
    seaArea: state.seaArea,
    wind: state.wind,
    current: state.current,
    playerFleet: state.playerFleet,
  };

  try {
    window.localStorage.setItem(
      SAVED_STATE_KEY,
      JSON.stringify({ version: 1, savedAt: Date.now(), ...snapshot }),
    );
    return true;
  } catch {
    return false;
  }
};

export default state;
