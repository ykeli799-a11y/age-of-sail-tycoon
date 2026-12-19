import { SAVED_STATE_KEY, START_TIME_PASSED } from '../constants';
import type { TradeGoodId } from '../data/tradeGoods';
import { Provisions, fleets, Fleets } from '../game/world/fleets';
import type { Port } from '../game/port/port';
import type { World } from '../game/world/world';
import type { QuestId } from '../interface/quest/questData';
import type { Position } from '../types';
import type { TransportRouteDemandHistory } from './transportSimulation';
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
  daysRemaining?: number;
  passengersOnboard?: number;
  freightOnboard?: number;
  passengerFareOnboard?: number;
  freightFareOnboard?: number;
  operatingCostOnboard?: number;
  eventLossOnboard?: number;
  eventNameOnboard?: string;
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
  passengerCount?: number;
  passengerFare?: number;
  passengerRevenue?: number;
  passengersDelivered?: boolean;
  passengerDeliveredAt?: number;
  freightUnits?: number;
  freightRevenue?: number;
  freightFare?: number;
  returnFreightUnits?: number;
  returnFreightRevenue?: number;
  returnFreightFare?: number;
  returnPassengerCount?: number;
  returnPassengerFare?: number;
  returnPassengerRevenue?: number;
  outboundRevenue?: number;
  outboundSettledAt?: number;
  outboundFreightUnits?: number;
}

export interface TradeReport {
  shipName: string;
  operationMode?: 'direct' | 'scheduled';
  destinationName: string;
  purchaseCost: number;
  revenue: number;
  profit: number;
  completedAt: number;
  completedRoundTrips?: number;
  eventLoss?: number;
  eventName?: string;
  passengerCount?: number;
  passengerRevenue?: number;
  passengerDeliveredAt?: number;
  returnPassengerCount?: number;
  returnPassengerRevenue?: number;
  returnPassengerDeliveredAt?: number;
  freightUnits?: number;
  outboundRevenue?: number;
  outboundSettledAt?: number;
  outboundFreightUnits?: number;
  returnFreightUnits?: number;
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
  freightUnits?: number;
  freightRevenue?: number;
  returnFreightUnits?: number;
  returnFreightRevenue?: number;
  returnPassengerCount?: number;
  returnPassengerFare?: number;
  returnPassengerRevenue?: number;
  outboundRevenue?: number;
  outboundSettledAt?: number;
  outboundFreightUnits?: number;
}

export interface AICompanyVoyage {
  shipIndex: number;
  shipId: string;
  destinationPortId: string;
  status: 'outbound' | 'returning';
  remainingDays: number;
  returnDays: number;
  passengersOnboard?: number;
  freightOnboard?: number;
  passengerFareOnboard?: number;
  freightFareOnboard?: number;
  operatingCostOnboard?: number;
  eventLossOnboard?: number;
  eventNameOnboard?: string;
  passengerCount: number;
  passengerFare: number;
  passengerCost: number;
  cargo: Array<{ goodId: TradeGoodId; quantity: number }>;
  cargoPurchaseCost: number;
  returnPassengerCount: number;
  returnPassengerFare: number;
  returnPassengerCost: number;
  returnCargo: Array<{ goodId: TradeGoodId; quantity: number }>;
  returnCargoPurchaseCost: number;
  freightUnits?: number;
  freightRevenue?: number;
  freightFare?: number;
  returnFreightUnits?: number;
  returnFreightRevenue?: number;
  returnFreightFare?: number;
}

export interface AICompany {
  id: string;
  name: string;
  homePortId: string;
  cash: number;
  completedVoyages: number;
  totalRevenue: number;
  totalProfit: number;
  lastQuarterProfit: number;
  passengersCarried: number;
  passengerRevenue: number;
  lastQuarterPassengerCount: number;
  lastQuarterPassengerRevenue: number;
  activeRoutes: string[];
  activePassengerRoutes: string[];
  activeFreightRoutes: string[];
  passengerRouteProfit: Record<string, number>;
  fleetShipIds: string[];
  fleetVoyages: AICompanyVoyage[];
}

export interface AICompanyQuarterlyReport {
  companyId: string;
  companyName: string;
  quarter: number;
  completedVoyages: number;
  purchaseCost: number;
  revenue: number;
  profit: number;
  closingCash: number;
  passengerCount: number;
  passengerRevenue: number;
  passengerCost: number;
  overheadCost?: number;
  passengersDispatched: number;
  passengerVoyages: number;
  activeRoutes: number;
  activePassengerRoutes: number;
  activeFreightRoutes: number;
  fleetCapacityShips: number;
  passengerCapacity: number;
  fleetCargoCapacity: number;
  fleetPurchaseCost: number;
  shipsAtSea: number;
  voyagesArrived: number;
  passengersInTransit: number;
  freightInTransit?: number;
  eventLoss?: number;
  cargoUnits: number;
  routesAdded: number;
  routesSuspended: number;
}

export type WorldEventType = 'festival' | 'fashion' | 'disease' | 'war' | 'storm' | 'pirates' | 'seaMonster';

export interface WorldEvent {
  id: string;
  type: WorldEventType;
  title: string;
  description: string;
  scope: 'city' | 'region';
  portId?: string;
  regionId?: string;
  category?: string;
  startedDay: number;
  endsDay: number;
  priceMultiplier: number;
  stockMultiplier: number;
}

export interface WorldNewsItem {
  id: string;
  day: number;
  headline: string;
  detail: string;
  severity: 'good' | 'warning' | 'danger' | 'info';
}

export interface QuarterlyTradeReport {
  quarter: number;
  generatedAt: number;
  completedVoyages: number;
  purchaseCost: number;
  fleetPurchaseCost: number;
  subsidiaryCost: number;
  revenue: number;
  profit: number;
  eventLoss: number;
  scheduledShipCount: number;
  shipsAtSea: number;
  passengerCount: number;
  passengerRevenue: number;
  freightUnits: number;
  passengersInTransit: number;
  freightInTransit: number;
  worldNews: WorldNewsItem[];
}

export type SubsidiaryType = 'hotel' | 'passengerOffice' | 'freightWarehouse';

export interface CompanySubsidiary {
  id: string;
  type: SubsidiaryType;
  portId: string;
  purchasePrice: number;
  quarterlyCost: number;
  foundedQuarter: number;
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
  playerFleetPurchaseCostThisQuarter: number;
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
  aiCompanies: AICompany[];
  aiCompanyQuarterlyReports: AICompanyQuarterlyReport[];
  worldEvents: WorldEvent[];
  worldNews: WorldNewsItem[];
  routeDemandHistory: TransportRouteDemandHistory;
  subsidiaries: CompanySubsidiary[];
  pendingTradeDispatches: Record<string, string>;
}

type SavedState = Partial<
  Pick<
    State,
    | 'portId'
    | 'timePassed'
    | 'fleets'
    | 'dayAtSea'
    | 'gold'
    | 'playerFleetPurchaseCostThisQuarter'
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
    | 'aiCompanies'
    | 'aiCompanyQuarterlyReports'
    | 'worldEvents'
    | 'worldNews'
    | 'routeDemandHistory'
    | 'subsidiaries'
    | 'pendingTradeDispatches'
    | 'seaArea'
    | 'wind'
    | 'current'
    | 'playerFleet'
  >
> & { version?: number };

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
            ? savedPlayerFleet.ships.map((ship, index) => {
                const savedVoyage = activeVoyages.find((voyage) => voyage.shipNumber === index);
                const fallbackPortId = savedVoyage &&
                  (savedVoyage.status === 'atDestination' || savedVoyage.status === 'returning')
                  ? savedVoyage.destinationPortId
                  : savedVoyage?.originPortId ?? '1';
                return {
                  ...ship,
                  operationMode: 'direct',
                  scheduledDestinationPortId: undefined,
                  portId: typeof ship.portId === 'string' ? ship.portId : fallbackPortId,
                };
              })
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
        ? candidate.quarterlyTradeReports.map((report) => ({
            ...report,
            subsidiaryCost: Number.isFinite(report.subsidiaryCost) ? report.subsidiaryCost : 0,
            passengerCount: Number.isFinite(report.passengerCount) ? report.passengerCount : 0,
            passengerRevenue: Number.isFinite(report.passengerRevenue) ? report.passengerRevenue : 0,
            freightUnits: Number.isFinite(report.freightUnits) ? report.freightUnits : 0,
            worldNews: Array.isArray(report.worldNews)
              ? report.worldNews.filter((item) =>
                  item && typeof item.id === 'string' &&
                  typeof item.headline === 'string' && Number.isFinite(item.day),
                )
              : [],
          }))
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
      aiCompanies: Array.isArray(candidate.aiCompanies)
        ? candidate.aiCompanies.filter((company) =>
            company && typeof company.id === 'string' &&
            typeof company.name === 'string' &&
            typeof company.homePortId === 'string' &&
            Number.isFinite(company.cash)).map((company) => ({
              ...company,
              completedVoyages: Number.isFinite(company.completedVoyages) ? company.completedVoyages : 0,
              totalRevenue: Number.isFinite(company.totalRevenue) ? company.totalRevenue : 0,
              totalProfit: Number.isFinite(company.totalProfit) ? company.totalProfit : 0,
              lastQuarterProfit: Number.isFinite(company.lastQuarterProfit) ? company.lastQuarterProfit : 0,
              passengersCarried: Number.isFinite(company.passengersCarried) ? company.passengersCarried : 0,
              fleetShipIds: Array.isArray(company.fleetShipIds) ? company.fleetShipIds.filter((shipId) => typeof shipId === 'string') : [],
              fleetVoyages: Array.isArray(company.fleetVoyages)
                ? company.fleetVoyages.filter((voyage) =>
                    voyage && typeof voyage.shipId === 'string' &&
                    Number.isInteger(voyage.shipIndex) && voyage.shipIndex >= 0 &&
                    typeof voyage.destinationPortId === 'string' &&
                    (voyage.status === 'outbound' || voyage.status === 'returning') &&
                    Number.isFinite(voyage.remainingDays) && voyage.remainingDays >= 0 &&
                    Number.isFinite(voyage.returnDays) && voyage.returnDays > 0,
                  ).map((voyage) => ({
                    ...voyage,
                    passengerCount: Number.isFinite(voyage.passengerCount) ? voyage.passengerCount : 0,
                    passengerFare: Number.isFinite(voyage.passengerFare) ? voyage.passengerFare : 0,
                    passengerCost: Number.isFinite(voyage.passengerCost) ? voyage.passengerCost : 0,
                    cargo: Array.isArray(voyage.cargo) ? voyage.cargo.filter((item) =>
                      item && typeof item.goodId === 'string' &&
                      Number.isFinite(item.quantity) && item.quantity > 0,
                    ).map((item) => ({ ...item, goodId: item.goodId as TradeGoodId })) : [],
                    cargoPurchaseCost: Number.isFinite(voyage.cargoPurchaseCost) ? voyage.cargoPurchaseCost : 0,
                    returnPassengerCount: Number.isFinite(voyage.returnPassengerCount) ? voyage.returnPassengerCount : 0,
                    returnPassengerFare: Number.isFinite(voyage.returnPassengerFare) ? voyage.returnPassengerFare : 0,
                    returnPassengerCost: Number.isFinite(voyage.returnPassengerCost) ? voyage.returnPassengerCost : 0,
                    returnCargo: Array.isArray(voyage.returnCargo) ? voyage.returnCargo.filter((item) =>
                      item && typeof item.goodId === 'string' &&
                      Number.isFinite(item.quantity) && item.quantity > 0,
                    ).map((item) => ({ ...item, goodId: item.goodId as TradeGoodId })) : [],
                    returnCargoPurchaseCost: Number.isFinite(voyage.returnCargoPurchaseCost) ? voyage.returnCargoPurchaseCost : 0,
                  }))
                : [],
              passengerRevenue: Number.isFinite(company.passengerRevenue) ? company.passengerRevenue : 0,
              lastQuarterPassengerCount: Number.isFinite(company.lastQuarterPassengerCount) ? company.lastQuarterPassengerCount : 0,
              lastQuarterPassengerRevenue: Number.isFinite(company.lastQuarterPassengerRevenue) ? company.lastQuarterPassengerRevenue : 0,
              activeRoutes: Array.isArray(company.activeRoutes) ? company.activeRoutes : (Array.isArray(company.activePassengerRoutes) ? company.activePassengerRoutes : []),
              activePassengerRoutes: Array.isArray(company.activePassengerRoutes) ? company.activePassengerRoutes : [],
              activeFreightRoutes: Array.isArray(company.activeFreightRoutes) ? company.activeFreightRoutes : [],
              passengerRouteProfit: company.passengerRouteProfit && typeof company.passengerRouteProfit === 'object' && !Array.isArray(company.passengerRouteProfit) ? company.passengerRouteProfit : {},
            }))
        : defaultAICompanies(),
      aiCompanyQuarterlyReports: Array.isArray(candidate.aiCompanyQuarterlyReports)
        ? candidate.aiCompanyQuarterlyReports.filter((report) =>
            report && typeof report.companyId === 'string' &&
            Number.isFinite(report.quarter) && Number.isFinite(report.profit)).map((report) => ({
              ...report,
             passengerCount: Number.isFinite(report.passengerCount) ? report.passengerCount : 0,
              passengerRevenue: Number.isFinite(report.passengerRevenue) ? report.passengerRevenue : 0,
              passengerCost: Number.isFinite(report.passengerCost) ? report.passengerCost : 0,
              passengersDispatched: Number.isFinite(report.passengersDispatched) ? report.passengersDispatched : 0,
              passengerVoyages: Number.isFinite(report.passengerVoyages) ? report.passengerVoyages : 0,
              activeRoutes: Number.isFinite(report.activeRoutes) ? report.activeRoutes : 0,
              activePassengerRoutes: Number.isFinite(report.activePassengerRoutes) ? report.activePassengerRoutes : 0,
              activeFreightRoutes: Number.isFinite(report.activeFreightRoutes) ? report.activeFreightRoutes : 0,
              fleetCapacityShips: Number.isFinite(report.fleetCapacityShips) ? report.fleetCapacityShips : 0,
              cargoUnits: Number.isFinite(report.cargoUnits) ? report.cargoUnits : 0,
              passengerCapacity: Number.isFinite(report.passengerCapacity) ? report.passengerCapacity : 0,
              fleetCargoCapacity: Number.isFinite(report.fleetCargoCapacity) ? report.fleetCargoCapacity : 0,
              fleetPurchaseCost: Number.isFinite(report.fleetPurchaseCost) ? report.fleetPurchaseCost : 0,
              shipsAtSea: Number.isFinite(report.shipsAtSea) ? report.shipsAtSea : 0,
              voyagesArrived: Number.isFinite(report.voyagesArrived) ? report.voyagesArrived : 0,
              passengersInTransit: Number.isFinite(report.passengersInTransit) ? report.passengersInTransit : 0,
              routesAdded: Number.isFinite(report.routesAdded) ? report.routesAdded : 0,
              routesSuspended: Number.isFinite(report.routesSuspended) ? report.routesSuspended : 0,
            }))
        : [],
      worldEvents: Array.isArray(candidate.worldEvents)
        ? candidate.worldEvents.filter((event) =>
            event && typeof event.id === 'string' &&
            typeof event.title === 'string' &&
            Number.isFinite(event.startedDay) && Number.isFinite(event.endsDay))
        : [],
      worldNews: Array.isArray(candidate.worldNews)
        ? candidate.worldNews.filter((item) =>
            item && typeof item.id === 'string' &&
            typeof item.headline === 'string' && Number.isFinite(item.day))
        : [],
      pendingTradeDispatches: candidate.pendingTradeDispatches && typeof candidate.pendingTradeDispatches === 'object' && !Array.isArray(candidate.pendingTradeDispatches)
        ? Object.fromEntries(Object.entries(candidate.pendingTradeDispatches).filter(([shipNumber, destinationPortId]) => /^\d+$/.test(shipNumber) && typeof destinationPortId === 'string'))
        : {},
      subsidiaries: Array.isArray(candidate.subsidiaries)
        ? candidate.subsidiaries.filter((asset) =>
            asset && typeof asset.id === 'string' &&
            (asset.type === 'hotel' || asset.type === 'passengerOffice' || asset.type === 'freightWarehouse') &&
            typeof asset.portId === 'string' &&
            Number.isFinite(asset.purchasePrice) && Number.isFinite(asset.quarterlyCost) &&
            Number.isFinite(asset.foundedQuarter),
          )
        : [],
      routeDemandHistory: candidate.routeDemandHistory && typeof candidate.routeDemandHistory === 'object'
        ? Object.fromEntries(Object.entries(candidate.routeDemandHistory).filter(([, entry]) =>
            entry && Number.isInteger(entry.consecutiveQuarters) && entry.consecutiveQuarters >= 1 &&
            Number.isInteger(entry.lastServedQuarter) && entry.lastServedQuarter >= 1,
          ))
        : {},
    };
  } catch {
    return {};
  }
};

const defaultAICompanies = (): AICompany[] => [
  { id: 'iberia', name: '伊比利亞商會', homePortId: '2', cash: 180000, completedVoyages: 0, totalRevenue: 0, totalProfit: 0, lastQuarterProfit: 0, passengersCarried: 0, passengerRevenue: 0, lastQuarterPassengerCount: 0, lastQuarterPassengerRevenue: 0, activeRoutes: [], activePassengerRoutes: [], activeFreightRoutes: [], passengerRouteProfit: {}, fleetShipIds: [], fleetVoyages: [] },
  { id: 'levant', name: '黎凡特商會', homePortId: '3', cash: 180000, completedVoyages: 0, totalRevenue: 0, totalProfit: 0, lastQuarterProfit: 0, passengersCarried: 0, passengerRevenue: 0, lastQuarterPassengerCount: 0, lastQuarterPassengerRevenue: 0, activeRoutes: [], activePassengerRoutes: [], activeFreightRoutes: [], passengerRouteProfit: {}, fleetShipIds: [], fleetVoyages: [] },
  { id: 'italia', name: '義大利商會', homePortId: '14', cash: 180000, completedVoyages: 0, totalRevenue: 0, totalProfit: 0, lastQuarterProfit: 0, passengersCarried: 0, passengerRevenue: 0, lastQuarterPassengerCount: 0, lastQuarterPassengerRevenue: 0, activeRoutes: [], activePassengerRoutes: [], activeFreightRoutes: [], passengerRouteProfit: {}, fleetShipIds: [], fleetVoyages: [] },
  { id: 'albion', name: '英格蘭商會', homePortId: '30', cash: 180000, completedVoyages: 0, totalRevenue: 0, totalProfit: 0, lastQuarterProfit: 0, passengersCarried: 0, passengerRevenue: 0, lastQuarterPassengerCount: 0, lastQuarterPassengerRevenue: 0, activeRoutes: [], activePassengerRoutes: [], activeFreightRoutes: [], passengerRouteProfit: {}, fleetShipIds: [], fleetVoyages: [] },
];

const savedState = loadSavedState();

const starterFleets: Fleets = {
  ...fleets,
  '1': {
    position: undefined,
    ships: [{
      id: '6',
      operationMode: 'direct',
      portId: '1',
      name: '探索者',
      crew: 10,
      cargo: [],
      durability: 30,
    }],
  },
};
const needsStarterSetup =
  (!savedState.fleets && !savedState.version) ||
  (savedState.version === 1 && !savedState.fleets?.['1']?.ships?.length &&
    (!savedState.gold || savedState.gold <= 0));

const state = {
  timePassed: START_TIME_PASSED,
  fleets: starterFleets,
  dayAtSea: 0,
  gold: 180000,
  playerFleetPurchaseCostThisQuarter: 0,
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
  aiCompanies: defaultAICompanies(),
  aiCompanyQuarterlyReports: [],
  worldEvents: [],
  worldNews: [],
  routeDemandHistory: {},
  subsidiaries: [],
  pendingTradeDispatches: {},
  mates: [
    {
      sailorId: '1',
      role: 0,
    },
  ] as Mate[],
  ...savedState,
  ...(needsStarterSetup ? {
    fleets: starterFleets,
    gold: 180000,
    mates: [{ sailorId: '1', role: 0 }],
  } : {}),
  // The world map is the permanent main screen; the player's starting port is Lisbon.
  // Ignore saved port scenes from the original character adventure.
  portId: null,
  tradeBasePortId: '1',
  // Resume the destination market if a ship arrived and is waiting for return cargo.
  buildingId: null,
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
    playerFleetPurchaseCostThisQuarter: state.playerFleetPurchaseCostThisQuarter,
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
    aiCompanies: state.aiCompanies,
    aiCompanyQuarterlyReports: state.aiCompanyQuarterlyReports,
    worldEvents: state.worldEvents,
    worldNews: state.worldNews,
    routeDemandHistory: state.routeDemandHistory,
    subsidiaries: state.subsidiaries,
    pendingTradeDispatches: state.pendingTradeDispatches,
    seaArea: state.seaArea,
    wind: state.wind,
    current: state.current,
    playerFleet: state.playerFleet,
  };

  try {
    window.localStorage.setItem(
      SAVED_STATE_KEY,
      JSON.stringify({ version: 2, savedAt: Date.now(), ...snapshot }),
    );
    return true;
  } catch {
    return false;
  }
};

export default state;
