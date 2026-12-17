import { regularPorts } from '../data/portData';
import { shipData } from '../data/shipData';
import { getPortData } from '../game/port/portUtils';
import state, {
  type AICompanyQuarterlyReport,
  type TradeReport,
} from './state';
import { getPassengerRouteDistance } from './passengerRoutes';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';
import { getFreightTransportQuote } from './freightTransport';
import { getPassengerEventMultiplier } from './actionsPort';
import { getActiveWorldEvents } from './worldEvents';
import { getAISeaTravelDays, getAIShipSpeedKnots } from './aiVoyagePhysics';
import { prepareAICompaniesForSharedQuarter } from './aiCompanies';
import { calculateAICompanyQuarterSettlement } from './aiCompanyAccounting';
import {
  getTransportTravelDays,
  getTransportOperatingCost,
  getRouteDemandHistoryMultiplier,
  updateRouteDemandHistory,
  simulateTransportQuarter,
  type TransportCompany,
  type TransportCompanyQuarterReport,
  type TransportCity,
  type TransportShip,
  type TransportSimulationOptions,
} from './transportSimulation';

const PLAYER_COMPANY_ID = 'player';

const transportCities: TransportCity[] = regularPorts.map((port, index) => ({
  id: String(index + 1),
  passengerDemand: 0,
  freightDemand: 0,
  passengerFarePerPerson: 20,
  freightFarePerUnit: 0,
  economy: port.economy,
  industry: port.industry,
}));

const getNauticalMiles = (fromCityId: string, toCityId: string): number | undefined => {
  const distance = getPassengerRouteDistance(fromCityId, toCityId);
  return distance === undefined ? undefined : distance * 10;
};

const getTransportOptions = (quarter: number): TransportSimulationOptions => ({
  getRouteDemand: (fromCity: TransportCity, toCity: TransportCity) => {
    const routeLength = getPassengerRouteDistance(fromCity.id, toCity.id);
    if (routeLength === undefined) return { passengers: 0, freight: 0 };

    const eventMultiplier = Math.sqrt(
      getPassengerEventMultiplier(fromCity.id) *
      getPassengerEventMultiplier(toCity.id),
    );
    const passengerDemand = getPassengerDemand(
      fromCity.economy ?? 0,
      toCity.economy ?? 0,
      eventMultiplier,
    ).demand;
    const freightDemand = getFreightTransportQuote({
      originPortId: fromCity.id,
      destinationPortId: toCity.id,
      routeLength,
      // Freight demand is city-pair based; the reference hull only validates
      // the quote and does not limit the shared demand pool.
      shipId: '1',
    })?.demandUnits ?? 0;

    const routeMultiplier = getRouteDemandHistoryMultiplier(
      state.routeDemandHistory,
      `${fromCity.id}:${toCity.id}`,
      quarter,
    );
    return {
      passengers: Math.round(passengerDemand * routeMultiplier),
      freight: Math.round(freightDemand * routeMultiplier),
    };
  },
  getHazard: (_company, _ship, fromCity, toCity) => {
    const activeEvents = [
      ...getActiveWorldEvents(fromCity.id),
      ...getActiveWorldEvents(toCity.id),
    ];
    const priorities: Record<string, number> = {
      pirates: 4,
      seaMonster: 3,
      war: 2,
      storm: 1,
    };
    const hazardEvent = activeEvents
      .filter((event) => priorities[event.type] !== undefined)
      .sort((left, right) => priorities[right.type] - priorities[left.type])[0];
    if (!hazardEvent) return undefined;

    const hazardSettings = {
      pirates: { probability: 0.22, lossRate: 0.22, type: 'combat' as const },
      seaMonster: { probability: 0.16, lossRate: 0.25, type: 'combat' as const },
      war: { probability: 0.14, lossRate: 0.18, type: 'combat' as const },
      storm: { probability: 0.12, lossRate: 0.12, type: 'weather' as const },
    }[hazardEvent.type as 'pirates' | 'seaMonster' | 'war' | 'storm'];

    return {
      name: hazardEvent.title,
      ...hazardSettings,
    };
  },
  getRouteFares: (
    company: TransportCompany,
    ship: TransportShip,
    fromCity: TransportCity,
    toCity: TransportCity,
    distanceNauticalMiles: number,
  ) => {
    const assignedDestinationId = ship.destinationCityId ?? toCity.id;
    const pricingDistance = getPassengerRouteDistance(
      company.homeCityId,
      assignedDestinationId,
    ) ?? distanceNauticalMiles / 10;
    const eventMultiplier = Math.sqrt(
      getPassengerEventMultiplier(fromCity.id) *
      getPassengerEventMultiplier(toCity.id),
    );
    const passengerFare = getPassengerFareQuote({
      companyHomePortId: company.homeCityId,
      destinationPortId: assignedDestinationId,
      seaRouteDistance: pricingDistance,
      demandMultiplier: 1,
      eventMultiplier,
    }).farePerPassenger;
    const freightFare = getFreightTransportQuote({
      originPortId: fromCity.id,
      destinationPortId: toCity.id,
      routeLength: distanceNauticalMiles / 10,
      shipId: ship.designId ?? '1',
    })?.farePerUnit ?? 0;

    return {
      passengerFarePerPerson: passengerFare,
      freightFarePerUnit: freightFare,
    };
  },
  getOperatingCost: (
    _company: TransportCompany,
    _ship: TransportShip,
    _fromCity: (typeof transportCities)[number],
    _toCity: (typeof transportCities)[number],
    distanceNauticalMiles: number,
    passengers: number,
    freightUnits: number,
  ) => getTransportOperatingCost(distanceNauticalMiles, passengers, freightUnits),
});

const buildPlayerShips = (): TransportShip[] =>
  state.tradeVoyages.flatMap((voyage) => {
    const ship = state.fleets['1'].ships[voyage.shipNumber];
    const design = ship ? shipData[ship.id] : undefined;
    if (!ship || !design) return [];

    const homeCityId = state.tradeBasePortId ?? voyage.originPortId ?? '1';
    const destinationCityId = voyage.destinationPortId;
    const routeLength = getPassengerRouteDistance(homeCityId, destinationCityId);
    if (routeLength === undefined) return [];

    const speedKnots = getAIShipSpeedKnots(ship.id);
    const travelDays = getTransportTravelDays(routeLength * 10, speedKnots);
    const currentCityId = ship.portId ?? (
      voyage.status === 'returning' || voyage.status === 'atDestination'
        ? destinationCityId
        : homeCityId
    );
    const targetCityId = currentCityId === homeCityId
      ? destinationCityId
      : homeCityId;
    const legacyElapsedDays = voyage.elapsedDays >= 0 && voyage.elapsedDays <= 1
      ? voyage.elapsedDays * travelDays
      : voyage.elapsedDays;
    const daysRemaining = voyage.daysRemaining !== undefined
      ? Math.max(0, voyage.daysRemaining)
      : voyage.status === 'atDestination'
        ? 0
        : Math.max(0, travelDays - legacyElapsedDays);

    return [{
      id: `player:${voyage.shipNumber}`,
      designId: ship.id,
      capacity: Math.max(0, design.capacity - design.minimumCrew),
      speedKnots,
      operatingCostPerNauticalMile: 0,
      durability: ship.durability ?? design.durability,
      weapons: design.usedGuns,
      eventLossOnboard: voyage.eventLossOnboard,
      eventNameOnboard: voyage.eventNameOnboard,
      currentCityId,
      destinationCityId,
      targetCityId,
      daysRemaining,
      passengersOnboard: voyage.passengersOnboard,
      freightOnboard: voyage.freightOnboard,
      passengerFareOnboard: voyage.passengerFareOnboard,
      freightFareOnboard: voyage.freightFareOnboard,
      operatingCostOnboard: voyage.operatingCostOnboard,
    }];
  });

const buildAIShips = (companyId: string, homeCityId: string): TransportShip[] => {
  const company = state.aiCompanies.find((item) => item.id === companyId);
  if (!company) return [];

  return company.fleetVoyages.flatMap((voyage) => {
    const design = shipData[voyage.shipId];
    const routeLength = getPassengerRouteDistance(homeCityId, voyage.destinationPortId);
    if (!design || routeLength === undefined) return [];

    const currentCityId = voyage.status === 'outbound'
      ? homeCityId
      : voyage.destinationPortId;
    const targetCityId = voyage.status === 'outbound'
      ? voyage.destinationPortId
      : homeCityId;

    return [{
      id: `ai:${companyId}:${voyage.shipIndex}`,
      designId: voyage.shipId,
      capacity: Math.max(0, design.capacity - design.minimumCrew),
      speedKnots: getAIShipSpeedKnots(voyage.shipId),
      operatingCostPerNauticalMile: 0,
      durability: design.durability,
      weapons: design.usedGuns,
      eventLossOnboard: voyage.eventLossOnboard,
      eventNameOnboard: voyage.eventNameOnboard,
      currentCityId,
      destinationCityId: voyage.destinationPortId,
      targetCityId,
      daysRemaining: voyage.remainingDays,
      passengersOnboard: voyage.passengersOnboard,
      freightOnboard: voyage.freightOnboard,
      passengerFareOnboard: voyage.passengerFareOnboard,
      freightFareOnboard: voyage.freightFareOnboard,
      operatingCostOnboard: voyage.operatingCostOnboard,
    }];
  });
};

const createPlayerTradeReports = (
  report: TransportCompanyQuarterReport | undefined,
): void => {
  if (!report) return;

  const legsByShip = new Map<string, TransportCompanyQuarterReport['legs']>();
  report.legs.forEach((leg) => {
    const legs = legsByShip.get(leg.shipId) ?? [];
    legs.push(leg);
    legsByShip.set(leg.shipId, legs);
  });

  const newReports: TradeReport[] = [];
  legsByShip.forEach((legs, shipId) => {
    const shipNumber = Number(shipId.split(':')[1]);
    const ship = state.fleets['1'].ships[shipNumber];
    const voyage = state.tradeVoyages.find((item) => item.shipNumber === shipNumber);
    if (!ship || !voyage) return;

    const revenue = legs.reduce((total, leg) => total + leg.revenue, 0);
    const operatingCost = legs.reduce((total, leg) => total + leg.operatingCost, 0);
    const passengerCount = legs.reduce((total, leg) => total + leg.passengers, 0);
    const passengerRevenue = legs.reduce((total, leg) => total + leg.passengerRevenue, 0);
    const freightUnits = legs.reduce((total, leg) => total + leg.freightUnits, 0);
    const eventLoss = legs.reduce((total, leg) => total + leg.eventLoss, 0);
    const eventName = [...new Set(legs.flatMap((leg) => leg.eventName ? [leg.eventName] : []))].join('、');

    newReports.push({
      shipName: ship.name,
      operationMode: 'direct',
      destinationName: getPortData(voyage.destinationPortId).name,
      purchaseCost: operatingCost,
      revenue,
      profit: revenue - operatingCost,
      completedAt: state.timePassed,
      completedRoundTrips: legs.filter((leg) => leg.completedRoundTrip).length,
      eventLoss,
      ...(eventName ? { eventName } : {}),
      passengerCount,
      passengerRevenue,
      passengerDeliveredAt: state.timePassed,
      freightUnits,
      outboundRevenue: revenue,
      outboundSettledAt: state.timePassed,
      outboundFreightUnits: freightUnits,
    });
  });

  if (newReports.length) {
    state.tradeReports.unshift(...newReports);
    state.tradeReports = state.tradeReports.slice(0, 200);
  }
};

const updatePlayerFleetAfterQuarter = (
  ships: TransportShip[],
): void => {
  ships.forEach((transportShip) => {
    const shipNumber = Number(transportShip.id.split(':')[1]);
    const ship = state.fleets['1'].ships[shipNumber];
    const voyage = state.tradeVoyages.find((item) => item.shipNumber === shipNumber);
    if (!ship || !voyage) return;

    const homeCityId = state.tradeBasePortId ?? voyage.originPortId ?? '1';
    const destinationCityId = voyage.destinationPortId;
    const routeLength = getPassengerRouteDistance(homeCityId, destinationCityId) ?? 0;
    const travelDays = getTransportTravelDays(
      routeLength * 10,
      transportShip.speedKnots,
    );
    const currentCityId = transportShip.currentCityId ?? homeCityId;
    const targetCityId = transportShip.targetCityId ?? homeCityId;
    const daysRemaining = Math.max(0, transportShip.daysRemaining ?? 0);

    ship.portId = currentCityId;
    voyage.originPortId = homeCityId;
    voyage.status = targetCityId === homeCityId ? 'returning' : 'outbound';
    voyage.travelDays = travelDays;
    voyage.elapsedDays = daysRemaining > 0
      ? Math.max(0, travelDays - daysRemaining)
      : currentCityId === homeCityId ? 0 : travelDays;
    voyage.daysRemaining = daysRemaining;
    voyage.passengersOnboard = transportShip.passengersOnboard;
    voyage.freightOnboard = transportShip.freightOnboard;
    voyage.passengerFareOnboard = transportShip.passengerFareOnboard;
    voyage.freightFareOnboard = transportShip.freightFareOnboard;
    voyage.operatingCostOnboard = transportShip.operatingCostOnboard;
    voyage.eventLossOnboard = transportShip.eventLossOnboard;
    voyage.eventNameOnboard = transportShip.eventNameOnboard;
    voyage.routeLength = routeLength;
    voyage.distanceTravelled = 0;
    voyage.position = getPortData(currentCityId).position;
    voyage.outboundRevenue = undefined;
    voyage.outboundSettledAt = undefined;
    voyage.outboundFreightUnits = undefined;
    voyage.passengersDelivered = false;
  });
};

const updateAICompaniesAfterQuarter = (
  quarter: number,
  transportCompanies: TransportCompany[],
  reports: TransportCompanyQuarterReport[],
  preparations: ReturnType<typeof prepareAICompaniesForSharedQuarter>,
  startingCash: Map<string, number>,
): void => {
  const quarterReports: AICompanyQuarterlyReport[] = [];
  const preparationByCompany = new Map(preparations.map((item) => [item.companyId, item]));

  state.aiCompanies.forEach((company) => {
    const transportCompany = transportCompanies.find((item) => item.id === company.id);
    const report = reports.find((item) => item.companyId === company.id);
    if (!transportCompany || !report) return;

    const preparation = preparationByCompany.get(company.id);
    const fleetPurchaseCost = preparation?.fleetPurchaseCost ?? 0;
    const previousRoutes = preparation?.previousRoutes ?? [...company.activeRoutes];
    const oldVoyages = new Map(company.fleetVoyages.map((voyage) => [voyage.shipIndex, voyage]));
    const nextVoyages = transportCompany.ships.flatMap((ship) => {
      const shipIndex = Number(ship.id.split(':')[2]);
      const oldVoyage = oldVoyages.get(shipIndex);
      if (!oldVoyage) return [];

      const currentCityId = ship.currentCityId ?? company.homePortId;
      const targetCityId = ship.targetCityId ?? company.homePortId;
      const daysRemaining = Math.max(0, ship.daysRemaining ?? 0);
      // A rival that finishes a round trip at its own base is free to choose a
      // new route next quarter rather than being locked into the old one.
      if (currentCityId === company.homePortId &&
        targetCityId !== company.homePortId &&
        daysRemaining === 0) return [];

      const routeLength = getPassengerRouteDistance(
        company.homePortId,
        oldVoyage.destinationPortId,
      ) ?? 0;
      const returnDays = getAISeaTravelDays(routeLength, oldVoyage.shipId);
      return [{
        ...oldVoyage,
        status: targetCityId === company.homePortId ? 'returning' as const : 'outbound' as const,
        remainingDays: daysRemaining,
        returnDays,
        passengersOnboard: ship.passengersOnboard,
        freightOnboard: ship.freightOnboard,
        passengerFareOnboard: ship.passengerFareOnboard,
        freightFareOnboard: ship.freightFareOnboard,
        operatingCostOnboard: ship.operatingCostOnboard,
        eventLossOnboard: ship.eventLossOnboard,
        eventNameOnboard: ship.eventNameOnboard,
      }];
    });

    company.fleetVoyages = nextVoyages;
    company.activeRoutes = [...new Set(nextVoyages.map((voyage) => voyage.destinationPortId))];
    company.activePassengerRoutes = [...company.activeRoutes];
    company.activeFreightRoutes = [...company.activeRoutes];

    const beforePurchaseCash = startingCash.get(company.id) ?? company.cash;
    const settlement = calculateAICompanyQuarterSettlement(
      beforePurchaseCash,
      transportCompany.cash,
      report.revenue,
      report.operatingCost,
      fleetPurchaseCost,
    );
    company.cash = settlement.closingCash;
    const overhead = settlement.overhead;
    const profit = settlement.profit;

    company.completedVoyages += report.completedRoundTrips;
    company.totalRevenue += report.revenue;
    company.totalProfit += profit;
    company.lastQuarterProfit = profit;
    company.passengersCarried += report.passengers;
    company.passengerRevenue += report.passengerRevenue;
    company.lastQuarterPassengerCount = report.passengers;
    company.lastQuarterPassengerRevenue = report.passengerRevenue;

    const fleetCargoCapacity = company.fleetShipIds.reduce(
      (total, shipId) => total + Math.max(0, shipData[shipId].capacity - shipData[shipId].minimumCrew),
      0,
    );
    const routesAdded = company.activeRoutes.filter((id) => !previousRoutes.includes(id)).length;
    const routesSuspended = previousRoutes.filter((id) => !company.activeRoutes.includes(id)).length;

    quarterReports.push({
      companyId: company.id,
      companyName: company.name,
      quarter,
      completedVoyages: report.completedRoundTrips,
      purchaseCost: report.operatingCost + overhead,
      revenue: report.revenue,
      profit,
      closingCash: company.cash,
      passengerCount: report.passengers,
      passengerRevenue: report.passengerRevenue,
      passengerCost: report.operatingCost,
      overheadCost: overhead,
      passengersDispatched: report.passengers,
      passengerVoyages: report.legs.filter((leg) => leg.passengers > 0).length,
      activeRoutes: company.activeRoutes.length,
      activePassengerRoutes: company.activePassengerRoutes.length,
      activeFreightRoutes: company.activeFreightRoutes.length,
      fleetCapacityShips: company.fleetShipIds.length,
      passengerCapacity: company.fleetShipIds.reduce(
        (total, shipId) => total + Math.floor(
          Math.max(0, shipData[shipId].capacity - shipData[shipId].minimumCrew) / 4,
        ),
        0,
      ),
      fleetCargoCapacity,
      fleetPurchaseCost,
      shipsAtSea: report.shipsAtSea,
      voyagesArrived: report.completedLegs,
      passengersInTransit: report.passengersInTransit,
      freightInTransit: report.freightInTransit,
      eventLoss: report.eventLoss,
      cargoUnits: report.freightUnits,
      routesAdded,
      routesSuspended,
    });
  });

  state.aiCompanyQuarterlyReports.unshift(...quarterReports);
  state.aiCompanyQuarterlyReports = state.aiCompanyQuarterlyReports.slice(0, 40);
};

/** Resolve player and all rival companies with one shared demand pool and one ruleset. */
export const runUnifiedTransportQuarter = (quarter: number): void => {
  const startingCash = new Map(
    state.aiCompanies.map((company) => [company.id, company.cash]),
  );
  const preparations = prepareAICompaniesForSharedQuarter(quarter);
  const playerHomeCityId = state.tradeBasePortId ?? '1';

  const playerCompany: TransportCompany = {
    id: PLAYER_COMPANY_ID,
    name: '玩家公司',
    homeCityId: playerHomeCityId,
    cash: state.gold,
    ships: buildPlayerShips(),
  };

  const aiCompanies: TransportCompany[] = state.aiCompanies.map((company) => ({
    id: company.id,
    name: company.name,
    homeCityId: company.homePortId,
    cash: company.cash,
    ships: buildAIShips(company.id, company.homePortId),
  }));

  const allCompanies = [playerCompany, ...aiCompanies];
  const rotation = allCompanies.length > 0
    ? ((quarter - 1) % allCompanies.length)
    : 0;
  const orderedCompanies = [
    ...allCompanies.slice(rotation),
    ...allCompanies.slice(0, rotation),
  ];

  const result = simulateTransportQuarter(
    orderedCompanies,
    transportCities,
    getNauticalMiles,
    90,
    getTransportOptions(quarter),
  );
  state.routeDemandHistory = updateRouteDemandHistory(
    state.routeDemandHistory,
    result.routeDemandServed,
    quarter,
  );

  const playerResult = result.companies.find((company) => company.id === PLAYER_COMPANY_ID);
  const playerReport = result.reports.find((report) => report.companyId === PLAYER_COMPANY_ID);
  if (playerResult) {
    state.gold = playerResult.cash;
    updatePlayerFleetAfterQuarter(playerResult.ships);
    createPlayerTradeReports(playerReport);
  }

  // Convoy and live-sailing state is retained only as a save-compatibility
  // shell. The transport-only game no longer advances or displays it.
  state.tradeConvoys = [];
  state.tradeConvoyVoyages = [];

  updateAICompaniesAfterQuarter(
    quarter,
    result.companies,
    result.reports,
    preparations,
    startingCash,
  );
};
