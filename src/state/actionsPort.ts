import updateInterface from './updateInterface';
import state, { saveState } from './state';
import { getUsedShips, isDay } from './selectors';
import { shipData } from '../data/shipData';
import { canBuildShip } from '../data/shipyardRules';
import { Provisions, Ship } from '../game/world/fleets';
import type { QuestId } from '../interface/quest/questData';
import { getAvailableSpace, getPlayerFleet, getPlayerFleetShip } from './selectorsFleet';
import getSailor from '../data/sailorData';
import { itemData, ItemId } from '../data/itemData';
import { TradeGoodId, tradeGoods } from '../data/tradeGoods';
import { buyMarketBatch, clearMarketPriceSession, getMarketQuote, getTradeInvestmentInfo, TRADE_INVESTMENT_STEP, sellToMarket } from './tradeMarket';
import { getPortData } from '../game/port/portUtils';
import { regularPorts } from '../data/portData';
import type { TradeVoyage, TradeReport, TradeConvoy, TradeConvoyVoyage } from './state';

import { START_DATE } from '../constants';
import { getCurrent, getIsSummer, getSeaArea, getWind } from '../game/world/windCurrent';
import { getVoyageSpeed } from '../game/world/voyageSpeed';
import { canShipSailRoute } from '../game/world/shipCapabilities';
import { canConvoySailRoute, getConvoyProfile, getConvoyMovementSpeed } from '../game/world/convoys';
import createMap from '../map';
import { findSeaRoute, getPositionAtSeaRouteDistance, getSeaRouteHeading, getSeaRouteLength } from '../game/world/seaRoute';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';
import { getPassengerRouteDistance } from './passengerRoutes';
import { getFreightTransportQuote } from './freightTransport';
import { getAISeaTravelDays } from './aiVoyagePhysics';
import { getActiveWorldEvents } from './worldEvents';
import { calculatePlayerQuarterProfit } from './aiCompanyAccounting';
import { getSubsidiaryPassengerDemandMultiplier, getSubsidiaryPassengerFareMultiplier } from './actionsSubsidiaries';

export const TRADE_HOME_PORT_ID = '1'; // Lisbon is the fixed home base for the transport simulation.

let tradeSeaMap: ReturnType<typeof createMap> | undefined;
const tradeSeaRoutes = new Map<string, ReturnType<typeof findSeaRoute>>();
const getTradeSeaRoute = (originPortId: string, destinationPortId: string) => {
  const routeKey = `${originPortId}:${destinationPortId}`;
  if (!tradeSeaRoutes.has(routeKey)) {
    tradeSeaMap = tradeSeaMap || createMap([0, 0]);
    tradeSeaRoutes.set(routeKey, findSeaRoute(
      getPortData(originPortId).position,
      getPortData(destinationPortId).position,
      tradeSeaMap.tilemapRows,
      tradeSeaMap.seaCollisionAt,
    ));
  }
  return tradeSeaRoutes.get(routeKey);
};
const passengerEventFactor = (type: string): number => {
  if (type === 'festival') return 1.45;
  if (type === 'fashion') return 1.12;
  if (type === 'disease') return 0.55;
  if (type === 'war') return 0.62;
  if (type === 'storm') return 0.78;
  if (type === 'pirates') return 0.7;
  if (type === 'seaMonster') return 0.84;
  return 1;
};

export const getPassengerEventMultiplier = (portId: string): number =>
  getActiveWorldEvents(portId).reduce(
    (factor, event) => factor * passengerEventFactor(event.type),
    1,
  );

export const getPassengerServiceQuote = (shipNumber: number, destinationPortId: string) => {
  const ship = state.fleets['1'].ships[shipNumber];
  const originPortId = state.tradeBasePortId ?? ship?.portId ?? TRADE_HOME_PORT_ID;
  if (!ship || !destinationPortId || destinationPortId === originPortId) return null;
  const origin = getPortData(originPortId);
  const destination = getPortData(destinationPortId);
  if (origin.isSupplyPort || destination.isSupplyPort) return null;
  const route = getTradeSeaRoute(originPortId, destinationPortId);
  if (!route || route.length < 2) return null;
  const routeLength = getSeaRouteLength(route);
  const demandEventMultiplier = Math.sqrt(
    getPassengerEventMultiplier(originPortId) *
    getPassengerEventMultiplier(destinationPortId),
  );
  const baseDemand = getPassengerDemand(origin.economy, destination.economy, demandEventMultiplier);
  const hotelDemandMultiplier = getSubsidiaryPassengerDemandMultiplier(destinationPortId);
  const demand = { ...baseDemand, demand: Math.min(100, Math.round(baseDemand.demand * hotelDemandMultiplier)) };
  // Ticket pricing is based on this operator's own registered base,
  // not the ship's temporary position. A ship can finish a voyage in another
  // city without changing the company's fare-distance policy.
  const companyHomePortId = state.tradeBasePortId ?? originPortId;
  const pricingRoute = getTradeSeaRoute(companyHomePortId, destinationPortId);
  const pricingDistance = pricingRoute && pricingRoute.length >= 2
    ? getSeaRouteLength(pricingRoute)
    : routeLength;
  const fare = getPassengerFareQuote({
    companyHomePortId,
    destinationPortId,
    seaRouteDistance: pricingDistance,
    demandMultiplier: getSubsidiaryPassengerFareMultiplier(companyHomePortId),
    eventMultiplier: demandEventMultiplier,
  });
  const availableBerths = Math.floor(Math.max(0, getAvailableSpace(shipNumber)) / 4);
  return {
    ...fare,
    ...demand,
    routeLength,
    availableBerths,
    availableSeats: Math.min(demand.demand, availableBerths),
    canSail: canShipSailRoute(ship.id, routeLength),
  };
};

export const updateGeneral = () => {
  updateInterface.general({
    portId: state.portId,
    buildingId: state.buildingId,
    timePassed: state.timePassed,
    gold: state.gold,
  });
};

export const enterBuilding = (buildingId: string) => {
  state.buildingId = buildingId;

  updateGeneral();
};

export const exitBuilding = (_sleep = false) => {
  // Building visits no longer advance the calendar. Time moves only when the
  // player explicitly ends a quarter from the management interface.
  state.buildingId = null;

  if (isDay()) {
    state.port.characters().spawnNpcs();
  } else {
    state.port.characters().despawnNpcs();
  }

  updateGeneral();
};

export const getAvailableSailorId = () =>
  state.mates.find(({ role }) => role === null || Number.isNaN(role))?.sailorId;

export const addShip = (ship: Omit<Ship, 'sailorId'>) => {
  const sailorId = getAvailableSailorId();
  const fleet = getPlayerFleet();

  if (!sailorId) {
    throw Error('Tried to add a ship to fleet despite no available sailors');
  }

  ship.operationMode = 'direct';
  ship.portId = ship.portId ?? state.portId ?? TRADE_HOME_PORT_ID;
  fleet.push(ship);

  for (let i = 0; i < state.mates.length; i += 1) {
    if (state.mates[i].sailorId === sailorId) {
      state.mates[i].role = fleet.length - 1;
      break;
    }
  }
};

const USED_SHIP_DURABILITY = 0.85;


/** Purchase a transport vessel directly from the selected city's shipyard. */
export const purchaseTransportShip = (shipId: string, portId: string): boolean => {
  const design = shipData[shipId];
  if (!design) return false;
  const port = getPortData(portId);
  if (port.isSupplyPort || !canBuildShip(shipId, port) || state.gold < design.basePrice) return false;

  const fleet = getPlayerFleet();
  fleet.push({
    id: shipId,
    name: `${design.name} ${fleet.length + 1}`,
    crew: design.minimumCrew,
    cargo: [],
    durability: design.durability,
    operationMode: 'direct',
    portId,
  });
  state.gold -= design.basePrice;
  state.playerFleetPurchaseCostThisQuarter += design.basePrice;
  updateGeneral();
  return true;
};


export const buildNewShip = (id: string, shipName: string) => {
  const port = state.portId ? getPortData(state.portId) : undefined;
  const ship = shipData[id];

  if (!port || port.isSupplyPort || !ship || !canBuildShip(id, port)) return false;
  if (state.gold < ship.basePrice || !getAvailableSailorId()) return false;

  state.gold -= ship.basePrice;
  addShip({
    id,
    name: shipName,
    crew: 0,
    cargo: [],
    durability: ship.durability,
  });
  updateGeneral();
  return true;
};

export const buyUsedShip = (id: string, shipName: string) => {
  const usedShip = getUsedShips();
  const { durability, basePrice } = shipData[usedShip[id]];

  state.gold -= basePrice;

  addShip({
    id: usedShip[id],
    name: shipName,
    crew: 0,
    cargo: [],
    durability: Math.floor(durability * USED_SHIP_DURABILITY),
  });

  delete usedShip[id];

  updateGeneral();
};

export const SELL_SHIP_MODIFIER = 0.5;

/** A vessel can only be sold while safely docked at the company's own base. */
export const canSellTransportShip = (shipNumber: number): boolean => {
  const ship = state.fleets['1'].ships[shipNumber];
  if (!ship) return false;
  const homePortId = state.tradeBasePortId ?? TRADE_HOME_PORT_ID;
  if ((ship.portId ?? homePortId) !== homePortId) return false;
  if (state.tradeVoyages.some((voyage) => voyage.shipNumber === shipNumber)) return false;
  if (state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(shipNumber))) return false;
  if (ship.cargo.some((item) => item.quantity > 0)) return false;
  return true;
};

/** Sell one docked vessel; sale value reflects its remaining durability. */
export const sellTransportShip = (shipNumber: number): boolean => {
  if (!canSellTransportShip(shipNumber)) return false;
  const fleet = getPlayerFleet();
  const ship = fleet[shipNumber];
  const design = shipData[ship.id];
  if (!design) return false;

  const saleValue = Math.round(
    design.basePrice * SELL_SHIP_MODIFIER *
    Math.max(0, Math.min(1, ship.durability / Math.max(1, design.durability))),
  );
  fleet.splice(shipNumber, 1);

  // Fleet entries are addressed by array index throughout the legacy save
  // format. Keep every surviving voyage and convoy member attached to the
  // same physical ship after an earlier ship is removed.
  state.tradeVoyages = state.tradeVoyages.map((voyage) => ({
    ...voyage,
    shipNumber: voyage.shipNumber > shipNumber
      ? voyage.shipNumber - 1
      : voyage.shipNumber,
  }));
  state.tradeConvoys = state.tradeConvoys.map((convoy) => ({
    ...convoy,
    shipNumbers: convoy.shipNumbers.map((number) =>
      number > shipNumber ? number - 1 : number,
    ),
  }));

  const remainingDrafts = Object.entries(state.pendingTradeDispatches ?? {})
    .map(([number, destination]) => [Number(number), destination] as [number, string])
    .filter(([number]) => number !== shipNumber)
    .map(([number, destination]) => [number > shipNumber ? number - 1 : number, destination] as [number, string]);
  state.pendingTradeDispatches = Object.fromEntries(
    remainingDrafts.map(([number, destination]) => [String(number), destination]),
  );

  state.mates.forEach((mate) => {
    if (mate.role === shipNumber) mate.role = null;
    else if (typeof mate.role === 'number' && mate.role > shipNumber) mate.role -= 1;
  });
  if (fleet.length && !state.mates.some((mate) => mate.role === 0)) {
    state.mates[0].role = 0;
  }

  state.gold += saleValue;
  updateGeneral();
  saveState();
  return true;
};

export const sellShipNumber = (shipNumber: number) => {
  if (state.tradeVoyages.length) return;
  const { id } = getPlayerFleetShip(shipNumber);

  const fleet = getPlayerFleet();
  fleet.splice(shipNumber, 1);

  const sellPrice = shipData[id].basePrice * SELL_SHIP_MODIFIER;
  state.gold += sellPrice;

  for (let i = 0; i < state.mates.length; i += 1) {
    if (state.mates[i].role === shipNumber) {
      state.mates[i].role = null;
      break;
    }
  }

  if (fleet.length && shipNumber === 0) {
    const mate = state.mates.find(({ role }) => role === 1);

    if (mate) {
      mate.role = null;
    }

    state.mates[0].role = 0;
  }

  updateGeneral();
};

export const provisionCost: { [key in Provisions]: number } = {
  water: 0,
  food: 20,
  lumber: 90,
  shot: 120,
};

export const supplyShip = (
  shipNumber: number,
  provision: Provisions,
  quantity: number,
) => {
  const { cargo } = state.fleets['1'].ships[shipNumber];

  const notNew = cargo.some((item) => {
    if (item.type === provision) {
      // eslint-disable-next-line no-param-reassign
      item.quantity += quantity;
      return true;
    }

    return false;
  });

  if (notNew) {
    state.fleets['1'].ships[shipNumber].cargo = cargo;
  } else {
    state.fleets['1'].ships[shipNumber].cargo.push({
      type: provision,
      quantity,
    });
  }

  state.gold -= provisionCost[provision] * quantity;

  updateGeneral();
};

export const completeQuest = (id: QuestId) => {
  state.quests.push(id);
};

export const receiveGold = (amount: number) => {
  state.gold += amount;

  updateGeneral();
};

export const checkIn = () => {
  updateInterface.fade(() => {
    exitBuilding(true);
  });
};

export const exitBuildingIfNotLodge = () => {
  if (state.buildingId !== '5') {
    exitBuilding();
  }
};

export const receiveFirstShip = () => {
  const id = '6';

  const { durability } = shipData[id];

  addShip({
    id,
    name: 'Hermes II',
    crew: 0,
    cargo: [],
    durability: Math.floor(durability * USED_SHIP_DURABILITY),
  });

  updateGeneral();
};

export const recruitRocco = () => {
  state.mates.push({
    sailorId: '32',
    role: null,
  });
};

export const recruitEnrico = () => {
  state.mates.push({
    sailorId: '33',
    role: null,
  });
};

export const assignFirstRoles = () => {
  if (Number.isNaN(state.mates[1].role)) {
    state.mates[1].role = 'firstMate';
  }

  if (Number.isNaN(state.mates[2].role)) {
    state.mates[2].role = 'bookKeeper';
  }

  /*
    In the original game, no check is done before assigning Rocco and Enrico their roles.
    If you hand them ships, they’ll be assigned First Mate and Bookkeeper while still
    remaining as captains (allowing them to captain 2 ships each).
   */
};

export const deposit = (amount: number) => {
  state.savings += amount;
  state.gold -= amount;

  updateGeneral();
};

export const withdraw = (amount: number) => {
  state.savings -= amount;
  state.gold += amount;

  updateGeneral();
};

export const borrow = (amount: number) => {
  state.debt += amount;
  state.gold += amount;

  updateGeneral();
};

export const repay = (amount: number) => {
  state.debt -= amount;
  state.gold -= amount;

  updateGeneral();
};

// TODO implement luck
export const pray = () => {};

export const donate = (amount: number) => {
  const percent = (amount / state.gold) * 100;
  state.gold -= amount;

  updateGeneral();

  return percent;
};

export const buyItem = (id: ItemId, gift = false) => {
  if (!gift) {
    const { price } = itemData[id];

    if (price > state.gold) {
      return false;
    }

    state.gold -= price;
  }

  state.items.push(id);

  updateGeneral();

  return true;
};

export const ITEM_SHOP_SELL_MULTIPLIER = 0.5;

export const sellItem = (i: number) => {
  const id = state.items[i];
  const { price } = itemData[id];

  state.gold += price * ITEM_SHOP_SELL_MULTIPLIER;
  state.items.splice(i, 1);

  updateGeneral();

  return true;
};

// cost in the original game is economy / 20 + 5
export const CREW_COST = 40;

export const recruitCrew = (amount: number) => {
  let remaining = amount;

  const ships = getPlayerFleet();

  for (let i = 0; i < ships.length; i += 1) {
    if (!remaining) {
      return;
    }

    let assign = shipData[ships[i].id].minimumCrew - ships[i].crew;

    if (assign > remaining) {
      assign = remaining;
    }

    ships[i].crew += assign;
    remaining -= assign;
  }

  state.gold -= amount * CREW_COST;

  updateGeneral();
};



export const autoSupplyShip = (shipNumber: number, allowReturning = false) => {
  const ship = getPlayerFleetShip(shipNumber);
  if (!ship || (!allowReturning && state.tradeVoyages.some((voyage) => voyage.shipNumber === shipNumber))) return;

  const minimumCrew = shipData[ship.id].minimumCrew;
  const crewNeeded = Math.max(0, minimumCrew - ship.crew);
  const crewCost = crewNeeded * CREW_COST;
  if (crewNeeded > 0 && state.gold >= crewCost) {
    ship.crew += crewNeeded;
    state.gold -= crewCost;
  }
  if (ship.crew <= 0) return;

  const addProvision = (provision: 'water' | 'food') => {
    const existing = ship.cargo.find((item) => item.type === provision);
    const current = existing?.quantity ?? 0;
    const needed = Math.max(0, ship.crew - current);
    const space = Math.max(0, getAvailableSpace(shipNumber));
    const affordable = provision === 'food' ? Math.floor(state.gold / provisionCost.food) : needed;
    const quantity = Math.min(needed, space, affordable);
    if (quantity <= 0) return;
    if (existing) existing.quantity += quantity;
    else ship.cargo.push({ type: provision, quantity });
    if (provision === 'food') state.gold -= quantity * provisionCost.food;
  };
  addProvision('water');
  addProvision('food');
};

export const autoSupplyFleetAtHome = () => {
  if (state.portId !== TRADE_HOME_PORT_ID) return;
  getPlayerFleet().forEach((_, index) => autoSupplyShip(index));
  updateGeneral();
};

export const investInPortTrade = (portId: string): boolean => {
  if (state.portId === null) return false;
  const port = getPortData(portId);
  if (port.isSupplyPort) return false;
  const info = getTradeInvestmentInfo(portId);
  if (info.progress >= 100) return false;
  const amount = Math.min(TRADE_INVESTMENT_STEP, info.target - info.invested);
  if (amount <= 0 || state.gold < amount) return false;

  state.gold -= amount;
  state.tradeInvestments[portId] = info.invested + amount;
  clearMarketPriceSession(portId);
  updateGeneral();
  return true;
};

export const buyTradeGood = (
  shipNumber: number,
  goodId: TradeGoodId,
  quantity: number,
) => {
  const ship = state.fleets['1'].ships[shipNumber];
  if (!ship || !Number.isInteger(quantity) || quantity <= 0) return false;
  const activeVoyage = state.tradeVoyages.find((voyage) => voyage.shipNumber === shipNumber);
  const convoy = state.tradeConvoys.find((item) => item.shipNumbers.includes(shipNumber));
  const activeConvoyVoyage = convoy ? state.tradeConvoyVoyages.find((voyage) => voyage.convoyId === convoy.id) : undefined;
  if ((activeVoyage && activeVoyage.status !== 'atDestination') || (activeConvoyVoyage && activeConvoyVoyage.status !== 'atDestination')) return false;

  const availableSpace = getAvailableSpace(shipNumber);
  const port = getPortData(
    activeVoyage?.status === 'atDestination'
      ? activeVoyage.destinationPortId
      : activeConvoyVoyage?.status === 'atDestination'
        ? activeConvoyVoyage.destinationPortId
        : TRADE_HOME_PORT_ID,
  );
  if (port.isSupplyPort) return false;
  if (quantity > availableSpace) return false;
  // The market locks one quoted unit price for the complete batch. Stock and
  // the next market price change only once, after this transaction succeeds.
  const purchase = buyMarketBatch(port.id, goodId, quantity, state.gold);
  if (!purchase) return false;
  const total = purchase.total;

  const existing = ship.cargo.find((item) => item.type === goodId);
  if (existing) {
    existing.quantity += quantity;
  } else {
    ship.cargo.push({ type: goodId, quantity });
  }
  state.gold -= total;
  if (activeVoyage?.status === 'atDestination') activeVoyage.purchaseCost += total;
  if (activeConvoyVoyage?.status === 'atDestination') activeConvoyVoyage.purchaseCost += total;
  updateGeneral();
  return true;
};

export const sellTradeGood = (
  shipNumber: number,
  goodId: TradeGoodId,
  quantity: number,
) => {
  const ship = state.fleets['1'].ships[shipNumber];
  if (!ship || !Number.isInteger(quantity) || quantity <= 0) return false;
  if (state.tradeVoyages.some((voyage) => voyage.shipNumber === shipNumber) || state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(shipNumber) && state.tradeConvoyVoyages.some((voyage) => voyage.convoyId === convoy.id))) return false;
  const cargo = ship.cargo.find((item) => item.type === goodId);
  if (!cargo || cargo.quantity < quantity) return false;

  const port = getPortData(TRADE_HOME_PORT_ID);
  if (port.isSupplyPort) return false;
  const quote = getMarketQuote(port.id, goodId, true);
  const revenue = quote.price * quantity;
  sellToMarket(port.id, goodId, quantity);
  cargo.quantity -= quantity;
  if (cargo.quantity === 0) {
    ship.cargo = ship.cargo.filter((item) => item.type !== goodId);
  }
  state.gold += revenue;
  updateGeneral();
  return true;
};


export const setShipOperationMode = (
  shipNumber: number,
  mode: 'direct' | 'scheduled',
  _destinationPortId?: string,
): boolean => {
  const ship = getPlayerFleetShip(shipNumber);
  if (!ship || mode !== 'direct' ||
    state.tradeVoyages.some((voyage) => voyage.shipNumber === shipNumber) ||
    state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(shipNumber))) return false;
  ship.operationMode = 'direct';
  ship.scheduledDestinationPortId = undefined;
  updateGeneral();
  return true;
};


export const createTradeConvoy = (
  shipNumbers: number[],
  destinationPortId: string,
): boolean => {
  const uniqueNumbers = [...new Set(shipNumbers)];
  if (uniqueNumbers.length < 2 || uniqueNumbers.length !== shipNumbers.length) return false;
  if (!destinationPortId || destinationPortId === TRADE_HOME_PORT_ID) return false;

  const members = uniqueNumbers.map((shipNumber) => ({
    shipNumber,
    ship: getPlayerFleetShip(shipNumber),
  }));
  if (members.some(({ ship }) => !ship || (ship.operationMode ?? 'direct') !== 'direct')) return false;
  if (members.some(({ shipNumber }) =>
    state.tradeVoyages.some((voyage) => voyage.shipNumber === shipNumber) ||
    state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(shipNumber))
  )) return false;

  const destination = getPortData(destinationPortId);
  if (destination.isSupplyPort) return false;
  const route = getTradeSeaRoute(TRADE_HOME_PORT_ID, destinationPortId);
  if (!route || route.length < 2) return false;
  const profileMembers = members.map(({ shipNumber, ship }) => ({
    shipNumber,
    ship: ship!,
  }));
  if (!canConvoySailRoute(profileMembers, getSeaRouteLength(route))) return false;

  const profile = getConvoyProfile(profileMembers);
  if (!profile) return false;
  const convoy: TradeConvoy = {
    id: `convoy-${Date.now()}-${state.tradeConvoys.length + 1}`,
    name: `編隊 ${state.tradeConvoys.length + 1}`,
    shipNumbers: uniqueNumbers,
    destinationPortId,
    operationMode: 'direct',
  };
  state.tradeConvoys.push(convoy);
  updateGeneral();
  return true;
};

export const dispatchTradeConvoy = (convoyId: string): boolean => {
  const convoy = state.tradeConvoys.find((item) => item.id === convoyId);
  if (!convoy || state.tradeConvoyVoyages.some((voyage) => voyage.convoyId === convoyId)) return false;
  if (state.portId !== TRADE_HOME_PORT_ID) return false;
  const members = convoy.shipNumbers.map((shipNumber) => ({ shipNumber, ship: getPlayerFleetShip(shipNumber) }));
  if (members.some(({ ship, shipNumber }) => !ship || (ship.operationMode ?? 'direct') !== 'direct' ||
    state.tradeVoyages.some((voyage) => voyage.shipNumber === shipNumber))) return false;
  if (!getPassengerRouteDistance(TRADE_HOME_PORT_ID, convoy.destinationPortId)) return false;
  const route = getTradeSeaRoute(TRADE_HOME_PORT_ID, convoy.destinationPortId);
  if (!route || route.length < 2) return false;
  const routeLength = getSeaRouteLength(route);
  const profileMembers = members.map(({ shipNumber, ship }) => ({ shipNumber, ship: ship! }));
  if (!canConvoySailRoute(profileMembers, routeLength)) return false;
  const freight = members.reduce((total, { ship }) => {
    const quote = getFreightTransportQuote({
      originPortId: TRADE_HOME_PORT_ID,
      destinationPortId: convoy.destinationPortId,
      routeLength,
      shipId: ship!.id,
    });
    return {
      units: total.units + (quote?.carriedUnits ?? 0),
      revenue: total.revenue + (quote?.revenue ?? 0),
    };
  }, { units: 0, revenue: 0 });
  if (freight.units <= 0) return false;
  const voyage: TradeConvoyVoyage = {
    convoyId, originPortId: TRADE_HOME_PORT_ID, destinationPortId: convoy.destinationPortId,
    status: 'outbound', elapsedDays: 0, travelDays: getAISeaTravelDays(routeLength, members[0]!.ship.id),
    purchaseCost: 0, revenue: 0, position: route[0], distanceTravelled: 0, routeLength,
    freightUnits: freight.units, freightRevenue: freight.revenue,
    returnFreightUnits: 0, returnFreightRevenue: 0,
  };
  state.tradeConvoyVoyages.push(voyage);
  clearMarketPriceSession(TRADE_HOME_PORT_ID);
  state.tradeMapView = true;
  state.portId = TRADE_HOME_PORT_ID;
  state.buildingId = null;
  updateGeneral();
  return true;
};

export const dispatchTradeConvoyReturn = (convoyId: string, passengerCount = 0): boolean => {
  const voyage = state.tradeConvoyVoyages.find((item) => item.convoyId === convoyId && item.status === 'atDestination');
  const convoy = state.tradeConvoys.find((item) => item.id === convoyId);
  if (!voyage || !convoy || !Number.isInteger(passengerCount) || passengerCount < 0) return false;
  const members = convoy.shipNumbers.map((shipNumber) => ({ shipNumber, ship: getPlayerFleetShip(shipNumber) }));
  if (members.some((member) => !member.ship)) return false;
  if (!getPassengerRouteDistance(voyage.destinationPortId, TRADE_HOME_PORT_ID)) return false;
  const route = getTradeSeaRoute(TRADE_HOME_PORT_ID, voyage.destinationPortId);
  if (!route || route.length < 2) return false;
  const routeLength = getSeaRouteLength(route);
  const profileMembers = members.filter((member): member is { shipNumber: number; ship: Ship } => !!member.ship);
  if (!canConvoySailRoute(profileMembers, routeLength)) return false;

  // Passenger demand and fare belong to the route, not each ship. Pool berths
  // across the fleet while reserving four cargo units for every passenger.
  const passengerQuote = passengerCount > 0
    ? getPassengerServiceQuote(profileMembers[0]!.shipNumber, TRADE_HOME_PORT_ID)
    : null;
  const totalBerths = profileMembers.reduce(
    (total, member) => total + Math.floor(Math.max(0, getAvailableSpace(member.shipNumber)) / 4),
    0,
  );
  if (passengerCount > 0 && (
    !passengerQuote ||
    passengerCount > passengerQuote.demand ||
    passengerCount > totalBerths
  )) return false;

  let passengersToAllocate = passengerCount;
  const freight = profileMembers.reduce((total, member) => {
    const availableSpace = Math.max(0, getAvailableSpace(member.shipNumber));
    const passengerBerths = Math.min(passengersToAllocate, Math.floor(availableSpace / 4));
    passengersToAllocate -= passengerBerths;
    const freightSpace = Math.max(0, availableSpace - passengerBerths * 4);
    const quote = getFreightTransportQuote({
      originPortId: voyage.destinationPortId,
      destinationPortId: TRADE_HOME_PORT_ID,
      routeLength,
      shipId: member.ship.id,
    });
    const units = Math.min(quote?.carriedUnits ?? 0, freightSpace);
    return {
      units: total.units + units,
      revenue: total.revenue + units * (quote?.farePerUnit ?? 0),
    };
  }, { units: 0, revenue: 0 });

  if (passengerCount <= 0 && freight.units <= 0) return false;
  voyage.returnFreightUnits = freight.units;
  voyage.returnFreightRevenue = freight.revenue;
  voyage.returnPassengerCount = passengerCount;
  voyage.returnPassengerFare = passengerQuote?.farePerPassenger ?? 0;
  voyage.returnPassengerRevenue = passengerCount * (passengerQuote?.farePerPassenger ?? 0);
  clearMarketPriceSession(voyage.destinationPortId);
  voyage.status = 'returning';
  voyage.elapsedDays = 0;
  voyage.distanceTravelled = 0;
  voyage.position = route[route.length - 1];
  voyage.routeLength = routeLength;
  voyage.weatherArea = undefined;
  state.buildingId = null;
  updateGeneral();
  return true;
};

export const disbandTradeConvoy = (convoyId: string): boolean => {
  const index = state.tradeConvoys.findIndex((convoy) => convoy.id === convoyId);
  if (index < 0) return false;
  const convoy = state.tradeConvoys[index];
  if (state.tradeConvoyVoyages.some((voyage) => voyage.convoyId === convoyId) || convoy.shipNumbers.some((shipNumber) =>
    state.tradeVoyages.some((voyage) => voyage.shipNumber === shipNumber)
  )) return false;
  state.tradeConvoys.splice(index, 1);
  updateGeneral();
  return true;
};

export const createQuarterlyTradeReport = (subsidiaryCost = 0) => {
  const previous = state.quarterlyTradeReports[0];
  const previousGeneratedAt = previous?.generatedAt ?? 0;
  const completed = state.tradeReports.filter(
    (report) => report.completedAt > previousGeneratedAt,
  );
  const scheduledShips = getPlayerFleet().filter(
    (ship) => ship.operationMode === 'scheduled',
  );
  const outboundPassengerReports = state.tradeReports.filter(
    (report) => (report.passengerDeliveredAt ?? report.completedAt) > previousGeneratedAt,
  );
  const returnPassengerReports = state.tradeReports.filter(
    (report) => (report.returnPassengerDeliveredAt ?? 0) > previousGeneratedAt,
  );
  const activeOutboundPassengerVoyages = state.tradeVoyages.filter(
    (voyage) => voyage.passengersDelivered &&
      (voyage.passengerDeliveredAt ?? 0) > previousGeneratedAt,
  );
  const completedQuarterRevenue = completed.reduce((total, item) => {
    const outboundWasThisQuarter = (item.outboundSettledAt ?? item.completedAt) > previousGeneratedAt;
    return total + (outboundWasThisQuarter
      ? item.revenue
      : item.revenue - (item.outboundRevenue ?? 0));
  }, 0);
  const activeOutboundRevenue = state.tradeVoyages
    .filter((voyage) => (voyage.outboundSettledAt ?? 0) > previousGeneratedAt)
    .reduce((total, voyage) => total + (voyage.outboundRevenue ?? 0), 0);
  const completedFreightUnits = completed.reduce((total, item) => {
    const outboundWasThisQuarter = (item.outboundSettledAt ?? item.completedAt) > previousGeneratedAt;
    return total + (outboundWasThisQuarter
      ? (item.freightUnits ?? 0)
      : (item.returnFreightUnits ?? Math.max(0, (item.freightUnits ?? 0) - (item.outboundFreightUnits ?? 0))));
  }, 0);
  const activeOutboundFreightUnits = state.tradeVoyages
    .filter((voyage) => (voyage.outboundSettledAt ?? 0) > previousGeneratedAt)
    .reduce((total, voyage) => total + (voyage.outboundFreightUnits ?? 0), 0);
  const activeSeaVoyages = state.tradeVoyages.filter((voyage) =>
    voyage.daysRemaining !== undefined
      ? voyage.daysRemaining > 0
      : (voyage.status === 'outbound' || voyage.status === 'returning') && voyage.elapsedDays > 0,
  ).length;
  const quarter = Math.floor(state.timePassed / (90 * 1440));
  const report: import('./state').QuarterlyTradeReport = {
    quarter,
    generatedAt: state.timePassed,
    completedVoyages: completed.reduce((sum, item) => sum + (item.completedRoundTrips ?? 1), 0),
    purchaseCost: completed.reduce((sum, item) => sum + item.purchaseCost, 0),
    fleetPurchaseCost: state.playerFleetPurchaseCostThisQuarter,
    subsidiaryCost,
    revenue: completedQuarterRevenue + activeOutboundRevenue,
    profit: calculatePlayerQuarterProfit(
      completedQuarterRevenue + activeOutboundRevenue,
      completed.reduce((sum, item) => sum + item.purchaseCost, 0) +
        state.playerFleetPurchaseCostThisQuarter + subsidiaryCost,
    ),
    eventLoss: completed.reduce((sum, item) => sum + (item.eventLoss ?? 0), 0),
    scheduledShipCount: scheduledShips.length,
    shipsAtSea: activeSeaVoyages,
    passengerCount:
      outboundPassengerReports.reduce((sum, item) => sum + (item.passengerCount ?? 0), 0) +
      returnPassengerReports.reduce((sum, item) => sum + (item.returnPassengerCount ?? 0), 0) +
      activeOutboundPassengerVoyages.reduce((sum, item) => sum + (item.passengerCount ?? 0), 0),
    passengerRevenue:
      outboundPassengerReports.reduce((sum, item) => sum + (item.passengerRevenue ?? 0), 0) +
      returnPassengerReports.reduce((sum, item) => sum + (item.returnPassengerRevenue ?? 0), 0) +
      activeOutboundPassengerVoyages.reduce((sum, item) => sum + (item.passengerRevenue ?? 0), 0),
    freightUnits: completedFreightUnits + activeOutboundFreightUnits,
    passengersInTransit: state.tradeVoyages.reduce(
      (sum, voyage) => sum + (voyage.passengersOnboard ?? 0),
      0,
    ),
    freightInTransit: state.tradeVoyages.reduce(
      (sum, voyage) => sum + (voyage.freightOnboard ?? 0),
      0,
    ),
    // Preserve the quarter's headlines in its report so news does not vanish
    // when the ticker rotates or the global news list rolls over.
    worldNews: state.worldNews.filter((item) =>
      item.day * 1440 > previousGeneratedAt && item.day * 1440 <= state.timePassed,
    ),
  };
  state.quarterlyTradeReports.unshift(report);
  state.playerFleetPurchaseCostThisQuarter = 0;
  updateGeneral();
};



let lastTradeDispatchError = '';
export const getLastTradeDispatchError = () => lastTradeDispatchError;

// Dispatch choices remain proposals until the player ends the quarter.
export const getPendingTradeDispatches = (): Array<{ shipNumber: number; destinationPortId: string }> =>
  Object.entries(state.pendingTradeDispatches ?? {})
    .map(([shipNumber, destinationPortId]) => ({ shipNumber: Number(shipNumber), destinationPortId }))
    .filter((item) => Number.isInteger(item.shipNumber) && item.shipNumber >= 0);

export const cancelPendingTradeShipDispatch = (shipNumber: number): void => {
  delete state.pendingTradeDispatches[String(shipNumber)];
  saveState();
};

export const stageTradeShipDispatch = (shipNumber: number, destinationPortId: string): boolean => {
  lastTradeDispatchError = '';
  const ship = state.fleets['1'].ships[shipNumber];
  if (!ship) { lastTradeDispatchError = '找不到所選船隻。'; return false; }
  const basePortId = state.tradeBasePortId ?? ship.portId ?? TRADE_HOME_PORT_ID;
  const existingVoyage = state.tradeVoyages.find((voyage) => voyage.shipNumber === shipNumber);
  const isIdleAtCompanyBase = Boolean(existingVoyage &&
    (existingVoyage.daysRemaining ?? 0) === 0 && existingVoyage.elapsedDays === 0 &&
    (ship.portId ?? basePortId) === basePortId);
  if (existingVoyage && existingVoyage.status !== 'atDestination' && !isIdleAtCompanyBase) {
    lastTradeDispatchError = '這艘船仍在航行中，必須等它完成本季航程後才能重新安排。';
    return false;
  }
  if (state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(shipNumber))) {
    lastTradeDispatchError = '這艘船目前屬於編隊，無法單獨派遣。'; return false;
  }
  if (destinationPortId === basePortId) { lastTradeDispatchError = '目的港不能與公司總部相同。'; return false; }
  const basePort = getPortData(basePortId);
  const destinationPort = getPortData(destinationPortId);
  if (basePort.isSupplyPort || destinationPort.isSupplyPort) {
    lastTradeDispatchError = '補給港不支援船隊運輸。';
    return false;
  }
  const routeLength = getPassengerRouteDistance(basePortId, destinationPortId);
  if (!routeLength) { lastTradeDispatchError = '本版本僅開放北歐與地中海航線。'; return false; }
  const route = getTradeSeaRoute(basePortId, destinationPortId);
  if (!route || route.length < 2 || !canShipSailRoute(ship.id, getSeaRouteLength(route))) {
    lastTradeDispatchError = '此船型無法執行這段海路，請選擇其他船隻或城市。'; return false;
  }
  state.pendingTradeDispatches[String(shipNumber)] = destinationPortId;
  saveState();
  return true;
};

export const applyPendingTradeShipDispatches = (): boolean => {
  const pending = getPendingTradeDispatches();

  // Validate the entire batch before changing any ship's live voyage.
  // This prevents a stale or invalid later draft from leaving an earlier
  // ship dispatched while the quarter itself is aborted.
  for (const { shipNumber, destinationPortId } of pending) {
    if (!stageTradeShipDispatch(shipNumber, destinationPortId)) {
      return false;
    }
  }

  for (const { shipNumber, destinationPortId } of pending) {
    if (!dispatchTradeShip(shipNumber, destinationPortId)) {
      // Keep the failed and not-yet-applied drafts for correction.
      saveState();
      return false;
    }
    delete state.pendingTradeDispatches[String(shipNumber)];
  }

  saveState();
  return true;
};

export const setTradeBasePort = (portId: string): boolean => {
  const portRecord = regularPorts[Number(portId) - 1];
  const port = getPortData(portId);
  if (!portRecord || port.isSupplyPort) {
    lastTradeDispatchError = '此城市不能設為公司總部。';
    return false;
  }

  const hasShipsAtSea = state.tradeVoyages.some((voyage) =>
    voyage.daysRemaining !== undefined
      ? voyage.daysRemaining > 0
      : voyage.status !== 'atDestination' &&
        voyage.elapsedDays > 0 &&
        voyage.elapsedDays < voyage.travelDays,
  );
  const currentBasePortId = state.tradeBasePortId ?? '1';
  const shipsAwayFromBase = state.fleets['1'].ships.some(
    (ship) => (ship.portId ?? currentBasePortId) !== currentBasePortId,
  );
  if (hasShipsAtSea || shipsAwayFromBase) {
    lastTradeDispatchError = '請等所有船隻返抵目前總部後，再遷移公司總部。';
    return false;
  }

  state.tradeBasePortId = portId;
  state.tradeVoyages = [];
  state.fleets['1'].ships.forEach((ship) => {
    ship.portId = portId;
  });
  updateGeneral();
  lastTradeDispatchError = '';
  return true;
};

export const dispatchTradeShip = (shipNumber: number, destinationPortId: string, passengerCount = 0) => {
  lastTradeDispatchError = '';
  const ship = state.fleets['1'].ships[shipNumber];
  if (!ship) { lastTradeDispatchError = '找不到所選船隻。'; return false; }
  const basePortId = state.tradeBasePortId ?? ship.portId ?? TRADE_HOME_PORT_ID;
  const existingVoyage = state.tradeVoyages.find((voyage) => voyage.shipNumber === shipNumber);
  const isIdleAtCompanyBase = Boolean(
    existingVoyage &&
    (existingVoyage.daysRemaining ?? 0) === 0 &&
    existingVoyage.elapsedDays === 0 &&
    (ship.portId ?? basePortId) === (state.tradeBasePortId ?? basePortId),
  );
  if (existingVoyage && existingVoyage.status !== 'atDestination' && !isIdleAtCompanyBase) {
    lastTradeDispatchError = '這艘船仍在航行中，請等本季結算返航後再重新派遣。';
    return false;
  }
  if (state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(shipNumber))) {
    lastTradeDispatchError = '這艘船目前屬於編隊，無法單獨派遣。';
    return false;
  }
  if (!Number.isInteger(passengerCount) || passengerCount < 0) { lastTradeDispatchError = '載客人數無效。'; return false; }
  if (destinationPortId === basePortId) { lastTradeDispatchError = '目的港不能與根據地相同。'; return false; }
  if (!getPassengerRouteDistance(basePortId, destinationPortId)) { lastTradeDispatchError = '本版本僅開放北歐與地中海航線。'; return false; }

  const from = getPortData(basePortId);
  const to = getPortData(destinationPortId);
  if (from.isSupplyPort || to.isSupplyPort) { lastTradeDispatchError = '補給港不支援船隊運輸。'; return false; }
  const route = getTradeSeaRoute(basePortId, destinationPortId);
  if (!route || route.length < 2) { lastTradeDispatchError = `航線計算失敗：${from.name} 到 ${to.name} 找不到連通的海路。`; return false; }
  const routeLength = getSeaRouteLength(route);
  if (!Number.isFinite(routeLength) || routeLength <= 0) { lastTradeDispatchError = '航線長度無效，船隊未派出。'; return false; }
  if (!canShipSailRoute(ship.id, routeLength)) { lastTradeDispatchError = '這種船型不適合這段航程，請改用耐航性更高的船隻。'; return false; }
  // Passenger and freight loads are calculated automatically by the shared
  // quarterly simulator from current city demand. The legacy count argument
  // remains accepted for saved UI callbacks but no longer controls the load.
  const purchaseCost = 0;
  if (existingVoyage) {
    // Quarterly transport results are already recorded in the company report.
    // Do not duplicate the old per-voyage ledger when changing an idle ship's route.
    state.tradeVoyages = state.tradeVoyages.filter((voyage) => voyage.shipNumber !== shipNumber);
  }

  const voyage: TradeVoyage = {
    shipNumber,
    originPortId: basePortId,
    destinationPortId,
    status: 'outbound',
    elapsedDays: 0,
    daysRemaining: 0,
    // Kept positive for compatibility with older save validators; never used as an ETA.
    travelDays: getAISeaTravelDays(routeLength, ship.id),
    position: route[0],
    distanceTravelled: 0,
    routeLength,
    purchaseCost,
    revenue: 0,
    passengerCount: 0,
    passengerFare: 0,
    passengerRevenue: 0,
    passengersDelivered: false,
    freightUnits: 0,
    freightRevenue: 0,
    returnFreightUnits: 0,
    returnFreightRevenue: 0,
    speedFactor: 1,
    windSpeed: 0,
    windDirection: 0,
    currentSpeed: 0,
    currentDirection: 0,
  };
  state.tradeVoyages.push(voyage);
  // The purchase session ends when this ship leaves; the next visit gets a
  // fresh quote based on the updated port inventory.
  clearMarketPriceSession(basePortId);
  // Keep the player docked at the home port. The voyage is shown in a
  // separate inset map instead of replacing the main port scene.
  state.tradeMapView = true;
  state.portId = null;
  state.buildingId = null;
  updateGeneral();
  return true;
};

export const dispatchTradeReturn = (shipNumber: number, passengerCount = 0) => {
  const voyage = state.tradeVoyages.find(
    (item) => item.shipNumber === shipNumber && item.status === 'atDestination',
  );
  if (!voyage) return false;
  const ship = state.fleets['1'].ships[shipNumber];
  if (!ship || !Number.isInteger(passengerCount) || passengerCount < 0) return false;

  const homePortId = voyage.originPortId;
  const destinationPortId = voyage.destinationPortId;
  const route = getTradeSeaRoute(homePortId, destinationPortId);
  if (!route || route.length < 2 || !canShipSailRoute(ship.id, getSeaRouteLength(route))) return false;
  const passengerQuote = passengerCount > 0
    ? getPassengerServiceQuote(shipNumber, homePortId)
    : null;
  if (passengerCount > 0 && (
    !passengerQuote || !passengerQuote.canSail || passengerCount > passengerQuote.availableSeats
  )) return false;

  const routeLength = getSeaRouteLength(route);
  const freightQuote = getFreightTransportQuote({
    originPortId: destinationPortId,
    destinationPortId: homePortId,
    routeLength,
    shipId: ship.id,
  });
  const passengerSpace = passengerCount * 4;
  const returnFreightUnits = Math.max(0, Math.min(
    freightQuote?.demandUnits ?? 0,
    getAvailableSpace(shipNumber) - passengerSpace,
  ));
  voyage.returnPassengerCount = passengerCount;
  voyage.returnPassengerFare = passengerQuote?.farePerPassenger ?? 0;
  voyage.returnPassengerRevenue = passengerCount * voyage.returnPassengerFare;
  voyage.returnFreightUnits = returnFreightUnits;
  voyage.returnFreightRevenue = returnFreightUnits * (freightQuote?.farePerUnit ?? 0);
  clearMarketPriceSession(destinationPortId);

  // The ship returns to the same port from which this voyage was dispatched.
  voyage.originPortId = homePortId;
  voyage.status = 'returning';
  voyage.elapsedDays = 0;
  voyage.distanceTravelled = 0;
  voyage.position = route[route.length - 1];
  voyage.routeLength = routeLength;
  voyage.weatherArea = undefined;
  state.buildingId = null;
  updateGeneral();
  return true;
};


/**
 * Resolve player transport in one discrete quarterly calculation.
 * No render-frame clock or wall-clock travel simulation is involved.
 */
export const advanceTradeVoyagesQuarter = (quarter: number): void => {
  const remaining: TradeVoyage[] = [];
  const completed: TradeReport[] = [];
  const quarterDays = 90;
  const settlementTime = quarter * quarterDays * 1440;

  state.tradeVoyages.forEach((voyage) => {
    const ship = state.fleets['1'].ships[voyage.shipNumber];
    if (!ship || voyage.status === 'atDestination') {
      remaining.push(voyage);
      return;
    }

    const outboundRoute = getTradeSeaRoute(voyage.originPortId, voyage.destinationPortId);
    if (!outboundRoute || outboundRoute.length < 2) {
      remaining.push(voyage);
      return;
    }

    const route = voyage.status === 'outbound' ? outboundRoute : [...outboundRoute].reverse();
    const routeLength = getSeaRouteLength(route);
    const travelDays = getAISeaTravelDays(routeLength, ship.id);
    if (!Number.isFinite(travelDays) || travelDays <= 0) {
      remaining.push(voyage);
      return;
    }

    voyage.travelDays = travelDays;
    voyage.routeLength = routeLength;
    const legacyProgress = voyage.distanceTravelled !== undefined && voyage.elapsedDays >= 0 && voyage.elapsedDays <= 1
      ? voyage.elapsedDays
      : undefined;
    const elapsedBeforeTurn = legacyProgress === undefined
      ? Math.max(0, voyage.elapsedDays)
      : legacyProgress * travelDays;
    const elapsedDays = Math.min(travelDays, elapsedBeforeTurn + quarterDays);
    const progress = Math.min(1, elapsedDays / travelDays);
    voyage.elapsedDays = elapsedDays;
    const travelledDistance = routeLength * progress;
    voyage.distanceTravelled = travelledDistance;
    voyage.position = getPositionAtSeaRouteDistance(route, travelledDistance);

    if (elapsedDays < travelDays) {
      remaining.push(voyage);
      return;
    }

    if (voyage.status === 'outbound') {
      const passengerRevenue = voyage.passengersDelivered
        ? 0
        : (voyage.passengerCount ?? 0) * (voyage.passengerFare ?? 0);
      voyage.passengerRevenue = (voyage.passengerRevenue ?? 0) + passengerRevenue;
      voyage.passengersDelivered = true;
      voyage.passengerDeliveredAt = settlementTime;
      voyage.outboundRevenue = passengerRevenue + (voyage.freightRevenue ?? 0);
      voyage.outboundSettledAt = settlementTime;
      voyage.outboundFreightUnits = voyage.freightUnits ?? 0;
      voyage.revenue += voyage.outboundRevenue;
      state.gold += voyage.outboundRevenue;
      voyage.status = 'atDestination';
      ship.portId = voyage.destinationPortId;
      voyage.elapsedDays = 0;
      voyage.distanceTravelled = 0;
      voyage.position = getPortData(voyage.destinationPortId).position;
      voyage.weatherArea = undefined;
      remaining.push(voyage);
      return;
    }

    const returnRevenue = (voyage.returnFreightRevenue ?? 0) + (voyage.returnPassengerRevenue ?? 0);
    ship.portId = voyage.originPortId;
    voyage.revenue += returnRevenue;
    state.gold += returnRevenue;
    completed.push({
      shipName: ship.name,
      operationMode: 'direct',
      destinationName: getPortData(voyage.destinationPortId).name,
      purchaseCost: voyage.purchaseCost,
      revenue: voyage.revenue,
      profit: voyage.revenue - voyage.purchaseCost,
      completedAt: settlementTime,
      passengerCount: voyage.passengerCount ?? 0,
      passengerRevenue: voyage.passengerRevenue ?? 0,
      passengerDeliveredAt: voyage.passengerDeliveredAt,
      returnPassengerCount: voyage.returnPassengerCount ?? 0,
      returnPassengerRevenue: voyage.returnPassengerRevenue ?? 0,
      returnPassengerDeliveredAt: settlementTime,
      freightUnits: (voyage.freightUnits ?? 0) + (voyage.returnFreightUnits ?? 0),
      outboundRevenue: voyage.outboundRevenue ?? 0,
      outboundSettledAt: voyage.outboundSettledAt,
      outboundFreightUnits: voyage.outboundFreightUnits ?? 0,
      returnFreightUnits: voyage.returnFreightUnits ?? 0,
    });
  });

  state.tradeVoyages = remaining;
  if (completed.length) state.tradeReports.unshift(...completed);
};


const advanceTradeConvoyVoyages = (): boolean => {
  let changed = false;
  const completed: TradeReport[] = [];
  state.tradeConvoyVoyages.forEach((voyage) => {
    if (voyage.status === 'atDestination') return;
    const convoy = state.tradeConvoys.find((item) => item.id === voyage.convoyId);
    if (!convoy) return;
    const members = convoy.shipNumbers.map((shipNumber) => ({ shipNumber, ship: getPlayerFleetShip(shipNumber) }))
      .filter((member): member is { shipNumber: number; ship: Ship } => !!member.ship);
    if (members.length < 2) return;
    const outboundRoute = getTradeSeaRoute(voyage.originPortId, voyage.destinationPortId);
    if (!outboundRoute || outboundRoute.length < 2) return;
    const route = voyage.status === 'outbound' ? outboundRoute : [...outboundRoute].reverse();
    const routeLength = getSeaRouteLength(route);
    const distance = Math.max(0, voyage.distanceTravelled ?? 0);
    const position = voyage.position ?? getPositionAtSeaRouteDistance(route, distance);
    const seaArea = getSeaArea(position);
    if (voyage.weatherArea !== seaArea || state.timePassed % 240 === 0 ||
      voyage.windDirection === undefined || voyage.currentDirection === undefined) {
      const summer = getIsSummer(START_DATE, state.timePassed);
      const wind = getWind(seaArea, summer);
      const current = getCurrent(seaArea);
      voyage.weatherArea = seaArea;
      voyage.windSpeed = wind.speed;
      voyage.windDirection = wind.direction;
      voyage.currentSpeed = current.speed;
      voyage.currentDirection = current.direction;
    }
    const wind = { direction: voyage.windDirection ?? 0, speed: voyage.windSpeed ?? 0 };
    const current = { direction: voyage.currentDirection ?? 0, speed: voyage.currentSpeed ?? 0 };
    const heading = getSeaRouteHeading(route, distance);
    const memberSpeeds = members.map(({ ship, shipNumber }) => {
      const mate = state.mates.find(({ role }) => role === shipNumber);
      const sailor = mate ? getSailor(mate.sailorId) : undefined;
      const captain = sailor || { navigationLevel: 0, stats: {
        leadership: 0, seamanship: 50, knowledge: 0, intuition: 0, courage: 0,
        swordplay: 0, charm: 0, luck: 0,
      }};
      return getVoyageSpeed(ship, captain, heading, wind, current);
    });
    const speed = getConvoyMovementSpeed(memberSpeeds);
    if (speed <= 0) return;
    const nextDistance = Math.min(routeLength, distance + speed / 80);
    voyage.distanceTravelled = nextDistance;
    voyage.position = getPositionAtSeaRouteDistance(route, nextDistance);
    voyage.elapsedDays = nextDistance / Math.max(routeLength, 1);
    voyage.routeLength = routeLength;
    changed = true;
    if (nextDistance < routeLength) return;
    if (voyage.status === 'outbound') {
      const destination = getPortData(voyage.destinationPortId);
      if (destination.isSupplyPort) return;
      // Convoys carry contracted freight, not purchased commodities.
      members.forEach(({ ship }) => {
        ship.cargo = ship.cargo.filter((item) => !(item.type in tradeGoods));
        ship.portId = voyage.destinationPortId;
      });
      voyage.revenue += voyage.freightRevenue ?? 0;
      voyage.outboundRevenue = voyage.revenue;
      voyage.outboundSettledAt = state.timePassed;
      voyage.outboundFreightUnits = voyage.freightUnits ?? 0;
      state.gold += voyage.revenue;
      voyage.status = 'atDestination';
      voyage.elapsedDays = 0;
      voyage.distanceTravelled = 0;
      voyage.position = route[route.length - 1];
      voyage.weatherArea = undefined;
      state.portId = TRADE_HOME_PORT_ID;
      state.buildingId = '1';
    } else {
      members.forEach(({ ship }) => {
        ship.cargo = ship.cargo.filter((item) => !(item.type in tradeGoods));
        ship.portId = TRADE_HOME_PORT_ID;
      });
      const returnFreightRevenue = voyage.returnFreightRevenue ?? 0;
      const returnPassengerRevenue = voyage.returnPassengerRevenue ?? 0;
      voyage.revenue += returnFreightRevenue + returnPassengerRevenue;
      state.gold += returnFreightRevenue + returnPassengerRevenue;
      completed.push({
        shipName: convoy.name, operationMode: 'direct',
        destinationName: getPortData(voyage.destinationPortId).name,
        purchaseCost: voyage.purchaseCost, revenue: voyage.revenue,
        profit: voyage.revenue - voyage.purchaseCost, completedAt: state.timePassed,
        freightUnits: (voyage.freightUnits ?? 0) + (voyage.returnFreightUnits ?? 0),
        outboundRevenue: voyage.outboundRevenue ?? 0,
        outboundSettledAt: voyage.outboundSettledAt,
        outboundFreightUnits: voyage.outboundFreightUnits ?? 0,
        returnFreightUnits: voyage.returnFreightUnits ?? 0,
        returnPassengerCount: voyage.returnPassengerCount ?? 0,
        returnPassengerRevenue,
        returnPassengerDeliveredAt: state.timePassed,
      });
      state.portId = TRADE_HOME_PORT_ID;
      state.buildingId = '1';
      members.forEach(({ shipNumber }) => autoSupplyShip(shipNumber, true));
    }
  });
  if (completed.length) state.tradeReports.unshift(...completed);
  state.tradeConvoyVoyages = state.tradeConvoyVoyages.filter((voyage) =>
    voyage.status !== 'returning' || (voyage.distanceTravelled ?? 0) < (voyage.routeLength ?? Number.POSITIVE_INFINITY));
  return changed || completed.length > 0;
};

export const advanceTradeVoyages = () => {
  const convoyChanged = advanceTradeConvoyVoyages();
  if (!state.tradeVoyages.length) {
    if (convoyChanged) updateGeneral();
    return;
  }

  const completed: TradeReport[] = [];
  let interfaceNeedsUpdate = false;

  state.tradeVoyages.forEach((voyage) => {
    const ship = state.fleets['1'].ships[voyage.shipNumber];
    if (!ship) return;
    // Hold the ship in port until the player buys its return cargo and orders it home.
    if (voyage.status === 'atDestination') return;

    const outboundRoute = getTradeSeaRoute(voyage.originPortId, voyage.destinationPortId);
    if (!outboundRoute || outboundRoute.length < 2) return;
    const route = voyage.status === 'outbound'
      ? outboundRoute
      : [...outboundRoute].reverse();
    const routeLength = getSeaRouteLength(route);
    voyage.routeLength = routeLength;
    const legacyProgress = voyage.travelDays > 0
      ? Math.max(0, Math.min(1, voyage.elapsedDays / voyage.travelDays))
      : 0;
    const distanceTravelled = Math.max(
      0,
      voyage.distanceTravelled ?? legacyProgress * routeLength,
    );
    const position = voyage.position ?? getPositionAtSeaRouteDistance(route, distanceTravelled);
    const seaArea = getSeaArea(position);

    if (
      voyage.weatherArea !== seaArea ||
      state.timePassed % 240 === 0 ||
      voyage.windDirection === undefined ||
      voyage.currentDirection === undefined
    ) {
      const summer = getIsSummer(START_DATE, state.timePassed);
      const wind = getWind(seaArea, summer);
      const current = getCurrent(seaArea);
      voyage.weatherArea = seaArea;
      voyage.windSpeed = wind.speed;
      voyage.windDirection = wind.direction;
      voyage.currentSpeed = current.speed;
      voyage.currentDirection = current.direction;
    }

    const wind = {
      direction: voyage.windDirection ?? 0,
      speed: voyage.windSpeed ?? 0,
    };
    const current = {
      direction: voyage.currentDirection ?? 0,
      speed: voyage.currentSpeed ?? 0,
    };
    const heading = getSeaRouteHeading(route, distanceTravelled);
    const mate = state.mates.find(({ role }) => role === voyage.shipNumber);
    const sailor = mate ? getSailor(mate.sailorId) : undefined;
    const captain = sailor || {
      navigationLevel: 0,
      stats: {
        leadership: 0,
        seamanship: 50,
        knowledge: 0,
        intuition: 0,
        courage: 0,
        swordplay: 0,
        charm: 0,
        luck: 0,
      },
    };
    const shipSpeed = getVoyageSpeed(ship, captain, heading, wind, current);

    // Keep the displayed ship speed in knots unchanged, but use a slower
    // conversion for the trade-simulation map so voyages progress gradually.
    // One world tick represents 20 in-game minutes; /80 gives a more measured
    // travel pace without changing hull, captain, wind or current calculations.
    const nextDistance = Math.min(
      routeLength,
      distanceTravelled + shipSpeed / 80,
    );
    voyage.distanceTravelled = nextDistance;
    voyage.position = getPositionAtSeaRouteDistance(route, nextDistance);
    voyage.speedFactor = shipSpeed;
    voyage.elapsedDays = nextDistance / Math.max(routeLength, 1);

    if (nextDistance < routeLength) return;

    if (voyage.status === 'outbound') {
      const destination = getPortData(voyage.destinationPortId);
      if (destination.isSupplyPort) return;

      // Legacy cargo is ignored in the transport-only ruleset.
      ship.cargo = ship.cargo.filter((item) => !(item.type in tradeGoods));
      const passengerRevenue = voyage.passengersDelivered
        ? 0
        : (voyage.passengerCount ?? 0) * (voyage.passengerFare ?? 0);
      voyage.passengerRevenue = (voyage.passengerRevenue ?? 0) + passengerRevenue;
      voyage.passengersDelivered = true;
      voyage.passengerDeliveredAt = state.timePassed;
      voyage.revenue += passengerRevenue + (voyage.freightRevenue ?? 0);
      const outboundRevenue = voyage.revenue;
      state.gold += outboundRevenue;
      voyage.status = 'atDestination';
      voyage.elapsedDays = 0;
      voyage.distanceTravelled = 0;
      voyage.position = route[route.length - 1];
      voyage.weatherArea = undefined;
      // Keep the protagonist at the home base, but open the destination's
      // market for loading the ship's second cargo before the return leg.
      state.portId = TRADE_HOME_PORT_ID;
      state.buildingId = '1';
      interfaceNeedsUpdate = true;
    } else {
      // Legacy cargo has no resale value in the transport-only ruleset.
      ship.cargo = ship.cargo.filter((item) => !(item.type in tradeGoods));
      const returnRevenue = voyage.returnFreightRevenue ?? 0;
      voyage.revenue += returnRevenue;
      state.gold += returnRevenue;
      const destination = getPortData(voyage.destinationPortId);
      completed.push({
        shipName: ship.name,
        operationMode: ship.operationMode ?? 'direct',
        destinationName: destination.name,
        purchaseCost: voyage.purchaseCost,
        revenue: voyage.revenue,
        profit: voyage.revenue - voyage.purchaseCost,
        completedAt: state.timePassed,
        passengerCount: voyage.passengerCount ?? 0,
        passengerRevenue: voyage.passengerRevenue ?? 0,
        passengerDeliveredAt: voyage.passengerDeliveredAt,
        freightUnits: (voyage.freightUnits ?? 0) + (voyage.returnFreightUnits ?? 0),
      });
      // The ship has physically returned and sold its second cargo at home.
      state.portId = voyage.originPortId;
      state.buildingId = '1';
      autoSupplyShip(voyage.shipNumber, true);
    }
  });

  if (completed.length) {
    state.tradeReports.unshift(...completed);
    interfaceNeedsUpdate = true;
  }

  const activeVoyages = state.tradeVoyages.filter(
    (voyage) => voyage.status !== 'returning' ||
      (voyage.distanceTravelled ?? 0) < (voyage.routeLength ?? Number.POSITIVE_INFINITY),
  );

  if (activeVoyages.length !== state.tradeVoyages.length) {
    interfaceNeedsUpdate = true;
  }
  state.tradeVoyages = activeVoyages;

  if (interfaceNeedsUpdate || convoyChanged) updateGeneral();
};
