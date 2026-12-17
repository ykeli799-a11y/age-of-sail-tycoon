import { regularPorts } from '../data/portData';
import { shipyardsToShips } from '../data/portShipyardData';
import { shipData } from '../data/shipData';
import type { TradeGoodId } from '../data/tradeGoods';
import { getPortData } from '../game/port/portUtils';
import { canShipSailRoute } from '../game/world/shipCapabilities';
import { advanceAIVoyage, getAISeaTravelDays, AI_QUARTER_DAYS } from './aiVoyagePhysics';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';
import { getPassengerRouteDistance } from './passengerRoutes';
import { getFreightTransportQuote } from './freightTransport';
import { getActiveWorldEvents } from './worldEvents';
import state, {
  type AICompany,
  type AICompanyQuarterlyReport,
  type AICompanyVoyage,
} from './state';
import { planAIFleetRoutes } from './aiRoutePlanner';
import { calculateAICompanyQuarterProfit } from './aiCompanyAccounting';
import {
  getTransportOperatingCost,
  getRouteDemandHistoryMultiplier,
} from './transportSimulation';

const AI_PASSENGER_CARGO_UNITS = 4;
const AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE = 0.03;

const getRouteCompetitionMultiplier = (
  company: AICompany,
  originPortId: string,
  destinationPortId: string,
): number => {
  const servesPair = (homePortId: string, routeDestinationId: string): boolean =>
    (homePortId === originPortId && routeDestinationId === destinationPortId) ||
    (homePortId === destinationPortId && routeDestinationId === originPortId);

  const playerCompetes = state.tradeVoyages.some((voyage) =>
    servesPair(
      state.tradeBasePortId ?? voyage.originPortId ?? '1',
      voyage.destinationPortId,
    ),
  );
  // Use the previous-quarter route snapshot. Fleet preparation mutates
  // voyages sequentially, so inspecting fleetVoyages here would make later
  // rivals see newly planned routes that earlier rivals could not see.
  const rivalCompaniesCompeting = state.aiCompanies.filter((rival) =>
    rival.id !== company.id &&
    rival.activeRoutes.some((destinationId) =>
      servesPair(rival.homePortId, destinationId),
    ),
  ).length;

  // Estimate only the share left after currently active competitors. The
  // simulator remains authoritative and allocates the exact shared demand.
  return 1 / (1 + rivalCompaniesCompeting + (playerCompetes ? 1 : 0));
};

const getPassengerEventFactor = (portId: string): number =>
  getActiveWorldEvents(portId).reduce((factor, event) => {
    const multiplier: Record<string, number> = {
      festival: 1.45,
      fashion: 1.12,
      disease: 0.55,
      war: 0.62,
      storm: 0.78,
      pirates: 0.7,
      seaMonster: 0.84,
    };
    return factor * (multiplier[event.type] ?? 1);
  }, 1);

interface AIVoyageOpportunity {
  destinationPortId: string;
  routeLength: number;
  passengerDemand: number;
  passengerFare: number;
  freightUnits: number;
  freightFare: number;
  requiredCapacity: number;
  expectedProfit: number;
}

const getMaximumAvailableShipCapacity = (
  company: AICompany,
  routeLength: number,
): number => {
  const origin = getPortData(company.homePortId);
  const busyShipIndexes = new Set(company.fleetVoyages.map((voyage) => voyage.shipIndex));
  const ownedCapacity = company.fleetShipIds.flatMap((shipId, shipIndex) =>
    !busyShipIndexes.has(shipIndex) && canShipSailRoute(shipId, routeLength)
      ? [Math.max(0, (shipData[shipId]?.capacity ?? 0) - (shipData[shipId]?.minimumCrew ?? 0))]
      : [],
  );
  const reserve = Math.max(20000, Math.round(Math.max(0, company.cash) * 0.2));
  const affordableCapacity = origin.isSupplyPort
    ? []
    : shipyardsToShips[origin.industryId]
        .filter((ship) => ship.industryRequirement <= origin.industry)
        .filter((ship) =>
          canShipSailRoute(ship.shipId, routeLength) &&
          shipData[ship.shipId].basePrice <= Math.max(0, company.cash - reserve),
        )
        .map((ship) => Math.max(0, shipData[ship.shipId].capacity - shipData[ship.shipId].minimumCrew));
  return Math.max(0, ...ownedCapacity, ...affordableCapacity);
};

const getVoyageOpportunities = (company: AICompany, quarter = 0): AIVoyageOpportunity[] => {
  const origin = getPortData(company.homePortId);
  if (origin.isSupplyPort) return [];

  const existingDestinations = new Set(
    company.fleetVoyages.map((voyage) => voyage.destinationPortId),
  );
  const eventMultiplierAtOrigin = getPassengerEventFactor(company.homePortId);

  return regularPorts.flatMap((port, index) => {
    const destinationPortId = String(index + 1);
    if (
      destinationPortId === company.homePortId ||
      existingDestinations.has(destinationPortId) ||
      getPortData(destinationPortId).isSupplyPort
    ) return [];

    const routeLength = getPassengerRouteDistance(company.homePortId, destinationPortId);
    if (!routeLength || !Number.isFinite(routeLength)) return [];

    const shipCapacity = getMaximumAvailableShipCapacity(company, routeLength);
    if (shipCapacity <= 0) return [];

    const eventMultiplier = Math.sqrt(
      eventMultiplierAtOrigin * getPassengerEventFactor(destinationPortId),
    );
    const outboundDemandMultiplier =
      getRouteDemandHistoryMultiplier(
        state.routeDemandHistory,
        `${company.homePortId}:${destinationPortId}`,
        quarter,
      ) * getRouteCompetitionMultiplier(
        company,
        company.homePortId,
        destinationPortId,
      );
    const demand = getPassengerDemand(
      origin.economy,
      port.economy,
      eventMultiplier,
    );
    const availablePassengerDemand = Math.round(
      demand.demand * outboundDemandMultiplier,
    );
    const fare = getPassengerFareQuote({
      companyHomePortId: company.homePortId,
      destinationPortId,
      seaRouteDistance: routeLength,
      demandMultiplier: 1,
      eventMultiplier,
    });
    const passengerCount = Math.min(
      availablePassengerDemand,
      Math.floor(shipCapacity / AI_PASSENGER_CARGO_UNITS),
    );
    const passengerRevenue = passengerCount * fare.farePerPassenger;
    const passengerCost = getTransportOperatingCost(
      routeLength * 10,
      passengerCount,
      0,
    );
    const quoteShipId = [
      ...company.fleetShipIds,
      ...shipyardsToShips[origin.industryId].map((ship) => ship.shipId),
    ].find((shipId) => canShipSailRoute(shipId, routeLength));
    if (!quoteShipId) return [];
    const freightQuote = getFreightTransportQuote({
      originPortId: company.homePortId,
      destinationPortId,
      routeLength,
      shipId: quoteShipId,
    });
    const freightUnits = Math.max(0, Math.min(
      Math.round((freightQuote?.demandUnits ?? 0) * outboundDemandMultiplier),
      shipCapacity - passengerCount * AI_PASSENGER_CARGO_UNITS,
    ));
    const freightFare = freightQuote?.farePerUnit ?? 0;
    const freightRevenue = freightUnits * freightFare;
    const freightCost = getTransportOperatingCost(
      routeLength * 10,
      0,
      freightUnits,
    );

    // Estimate the return leg as part of the same round trip. A destination
    // with strong outbound demand but no return demand should not look as
    // profitable as a balanced two-way route.
    const returnDemandMultiplier =
      getRouteDemandHistoryMultiplier(
        state.routeDemandHistory,
        `${destinationPortId}:${company.homePortId}`,
        quarter,
      ) * getRouteCompetitionMultiplier(
        company,
        destinationPortId,
        company.homePortId,
      );
    const returnDemand = getPassengerDemand(
      port.economy,
      origin.economy,
      eventMultiplier,
    );
    const availableReturnPassengerDemand = Math.round(
      returnDemand.demand * returnDemandMultiplier,
    );
    const returnFare = getPassengerFareQuote({
      companyHomePortId: company.homePortId,
      destinationPortId: company.homePortId,
      seaRouteDistance: routeLength,
      demandMultiplier: 1,
      eventMultiplier,
    });
    // Match the real return-loading rule: passengers consume operating cash
    // before the ship sails home. Count only the passengers the company could
    // actually afford after settling the outbound leg.
    const returnCashAvailable = Math.max(
      0,
      company.cash - passengerCost + passengerRevenue + freightRevenue,
    );
    const returnPassengerOperatingCost = getTransportOperatingCost(
      routeLength * 10,
      1,
      0,
    );
    const affordableReturnPassengers = returnPassengerOperatingCost > 0
      ? Math.floor(returnCashAvailable / returnPassengerOperatingCost)
      : 0;
    const returnPassengerCount = Math.min(
      availableReturnPassengerDemand,
      Math.floor(shipCapacity / AI_PASSENGER_CARGO_UNITS),
      affordableReturnPassengers,
    );
    const returnPassengerRevenue =
      returnPassengerCount * returnFare.farePerPassenger;
    const returnPassengerCost = getTransportOperatingCost(
      routeLength * 10,
      returnPassengerCount,
      0,
    );
    const returnFreightQuote = getFreightTransportQuote({
      originPortId: destinationPortId,
      destinationPortId: company.homePortId,
      routeLength,
      shipId: quoteShipId,
    });
    const returnFreightUnits = Math.max(0, Math.min(
      Math.round((returnFreightQuote?.demandUnits ?? 0) * returnDemandMultiplier),
      shipCapacity - returnPassengerCount * AI_PASSENGER_CARGO_UNITS,
    ));
    const returnFreightRevenue =
      returnFreightUnits * (returnFreightQuote?.farePerUnit ?? 0);
    const returnFreightCost = getTransportOperatingCost(
      routeLength * 10,
      0,
      returnFreightUnits,
    );

    const outboundLoad = passengerCount * AI_PASSENGER_CARGO_UNITS + freightUnits;
    const returnLoad =
      returnPassengerCount * AI_PASSENGER_CARGO_UNITS + returnFreightUnits;
    const requiredCapacity = Math.max(outboundLoad, returnLoad);
    const expectedProfit =
      passengerRevenue + freightRevenue + returnPassengerRevenue +
      returnFreightRevenue - passengerCost - freightCost -
      returnPassengerCost - returnFreightCost;

    return expectedProfit > 0
      ? [{
          destinationPortId,
          routeLength,
          passengerDemand: demand.demand,
          passengerFare: fare.farePerPassenger,
          freightUnits,
          freightFare,
          requiredCapacity,
          expectedProfit,
        }]
      : [];
  });
};

interface AIVoyageQuarterResult {
  revenue: number;
  purchaseCost: number;
  passengerCost: number;
  passengerCount: number;
  passengersDispatched: number;
  passengerRevenue: number;
  passengerVoyages: number;
  cargoUnits: number;
  voyagesArrived: number;
  completedVoyages: number;
}

const getReturnLoad = (
  company: AICompany,
  voyage: AICompanyVoyage,
): Pick<AICompanyVoyage,
  'returnPassengerCount' | 'returnPassengerFare' | 'returnPassengerCost' |
  'returnCargo' | 'returnCargoPurchaseCost' | 'returnFreightUnits' |
  'returnFreightRevenue' | 'returnFreightFare'
> => {
  const destination = getPortData(voyage.destinationPortId);
  const home = getPortData(company.homePortId);
  const capacity = Math.max(0, (shipData[voyage.shipId]?.capacity ?? 0) - (shipData[voyage.shipId]?.minimumCrew ?? 0));
  const routeLength = getPassengerRouteDistance(
    voyage.destinationPortId,
    company.homePortId,
  ) ?? 0;
  if (destination.isSupplyPort || home.isSupplyPort || routeLength <= 0 || capacity <= 0) {
    return {
      returnPassengerCount: 0,
      returnPassengerFare: 0,
      returnPassengerCost: 0,
      returnCargo: [],
      returnCargoPurchaseCost: 0,
      returnFreightUnits: 0,
      returnFreightRevenue: 0,
      returnFreightFare: 0,
    };
  }

  const eventMultiplier = Math.sqrt(
    getPassengerEventFactor(voyage.destinationPortId) *
    getPassengerEventFactor(company.homePortId),
  );
  const demand = getPassengerDemand(
    destination.economy,
    home.economy,
    eventMultiplier,
  );
  const fare = getPassengerFareQuote({
    companyHomePortId: company.homePortId,
    destinationPortId: company.homePortId,
    seaRouteDistance: routeLength,
    // Demand already includes event effects; fare pricing applies the event once.
    demandMultiplier: 1,
    eventMultiplier,
  });
  const passengerOperatingCost = routeLength *
    AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE;
  const affordablePassengers = passengerOperatingCost > 0
    ? Math.floor(Math.max(0, company.cash) / passengerOperatingCost)
    : 0;
  const returnPassengerCount = Math.min(
    demand.demand,
    Math.floor(capacity / AI_PASSENGER_CARGO_UNITS),
    affordablePassengers,
  );
  const returnPassengerCost = Math.round(
    routeLength * returnPassengerCount *
    AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
  );
  const quote = getFreightTransportQuote({
    originPortId: voyage.destinationPortId,
    destinationPortId: company.homePortId,
    routeLength,
    shipId: voyage.shipId,
  });
  const returnFreightUnits = Math.max(0, Math.min(
    quote?.demandUnits ?? 0,
    capacity - returnPassengerCount * AI_PASSENGER_CARGO_UNITS,
  ));
  const returnFreightFare = quote?.farePerUnit ?? 0;

  return {
    returnPassengerCount,
    returnPassengerFare: fare.farePerPassenger,
    returnPassengerCost,
    returnCargo: [],
    returnCargoPurchaseCost: 0,
    returnFreightUnits,
    returnFreightFare,
    returnFreightRevenue: returnFreightUnits * returnFreightFare,
  };
};

const advanceAIFleetVoyages = (
  company: AICompany,
  voyagesToAdvance?: AICompanyVoyage[],
): AIVoyageQuarterResult => {
  const result: AIVoyageQuarterResult = {
    revenue: 0,
    purchaseCost: 0,
    passengerCost: 0,
    passengerCount: 0,
    passengersDispatched: 0,
    passengerRevenue: 0,
    passengerVoyages: 0,
    cargoUnits: 0,
    voyagesArrived: 0,
    completedVoyages: 0,
  };
  const remainingVoyages: AICompanyVoyage[] = [];

  const selectedVoyages = voyagesToAdvance ?? company.fleetVoyages;
  selectedVoyages.forEach((voyage) => {
    const current: AICompanyVoyage = {
      ...voyage,
      cargo: [...voyage.cargo],
      returnCargo: [...(voyage.returnCargo ?? [])],
    };
    const progress = advanceAIVoyage(current, AI_QUARTER_DAYS);

    if (progress.arrived) {
      result.voyagesArrived += 1;
      let voyageRevenue = 0;

      if (current.passengerCount > 0) {
        const passengerRevenue = current.passengerCount * current.passengerFare;
        company.cash += passengerRevenue;
        voyageRevenue += passengerRevenue;
        result.passengerCount += current.passengerCount;
        result.passengerRevenue += passengerRevenue;
        result.passengerVoyages += 1;
      }

      const freightRevenue = (current.freightUnits ?? 0) * (current.freightFare ?? 0);
      company.cash += freightRevenue;
      voyageRevenue += freightRevenue;
      result.cargoUnits += current.freightUnits ?? 0;

      // Legacy commodity cargo is ignored; freight is settled as a transport contract.
      company.passengerRouteProfit[current.destinationPortId] =
        (company.passengerRouteProfit[current.destinationPortId] ?? 0) +
        voyageRevenue - current.cargoPurchaseCost - current.passengerCost;
      result.revenue += voyageRevenue;

      // Load the return leg at the destination instead of sending the vessel home empty.
      const returnLoad = getReturnLoad(company, current);
      company.cash -= returnLoad.returnPassengerCost + returnLoad.returnCargoPurchaseCost;
      result.purchaseCost += returnLoad.returnPassengerCost + returnLoad.returnCargoPurchaseCost;
      result.passengerCost += returnLoad.returnPassengerCost;
      result.passengersDispatched += returnLoad.returnPassengerCount;
      current.returnPassengerCount = returnLoad.returnPassengerCount;
      current.returnPassengerFare = returnLoad.returnPassengerFare;
      current.returnPassengerCost = returnLoad.returnPassengerCost;
      current.returnCargo = returnLoad.returnCargo;
      current.returnCargoPurchaseCost = returnLoad.returnCargoPurchaseCost;
      current.returnFreightUnits = returnLoad.returnFreightUnits;
      current.returnFreightFare = returnLoad.returnFreightFare;
      current.returnFreightRevenue = returnLoad.returnFreightRevenue;

      current.passengerCount = 0;
      current.passengerFare = 0;
      current.passengerCost = 0;
      current.cargo = [];
      current.cargoPurchaseCost = 0;
      current.freightUnits = 0;
      current.freightRevenue = 0;
    }

    if (progress.status === 'completed') {
      // Settle the return leg only after the ship reaches its home port.
      let returnRevenue = 0;
      if (current.returnPassengerCount > 0) {
        const passengerRevenue =
          current.returnPassengerCount * current.returnPassengerFare;
        company.cash += passengerRevenue;
        returnRevenue += passengerRevenue;
        result.passengerCount += current.returnPassengerCount;
        result.passengerRevenue += passengerRevenue;
        result.passengerVoyages += 1;
      }
      const returnFreightRevenue = current.returnFreightRevenue ?? (
        (current.returnFreightUnits ?? 0) * (current.returnFreightFare ?? 0)
      );
      company.cash += returnFreightRevenue;
      returnRevenue += returnFreightRevenue;
      result.cargoUnits += current.returnFreightUnits ?? 0;

      // Legacy return cargo has no resale value in the transport-only ruleset.
      result.revenue += returnRevenue;
      company.passengerRouteProfit[current.destinationPortId] =
        (company.passengerRouteProfit[current.destinationPortId] ?? 0) +
        returnRevenue - current.returnCargoPurchaseCost -
        current.returnPassengerCost;
      result.completedVoyages += 1;
      return;
    }

    current.status = progress.status;
    current.remainingDays = progress.remainingDays;
    remainingVoyages.push(current);
  });

  if (voyagesToAdvance) {
    const selectedSet = new Set(voyagesToAdvance);
    company.fleetVoyages = [
      ...company.fleetVoyages.filter((voyage) => !selectedSet.has(voyage)),
      ...remainingVoyages,
    ];
  } else {
    company.fleetVoyages = remainingVoyages;
  }
  return result;
};

export interface AISharedQuarterPreparation {
  companyId: string;
  fleetPurchaseCost: number;
  routesAdded: number;
  routesSuspended: number;
  previousRoutes: string[];
}

/**
 * Prepare rival fleets for the shared transport simulator.
 * This retains the existing shipyard and route-selection strategy, but leaves
 * every passenger/freight load, fare, operating cost and voyage settlement to
 * the same engine used by the player.
 */
export const prepareAICompaniesForSharedQuarter = (quarter: number): AISharedQuarterPreparation[] =>
  state.aiCompanies.map((company) => {
    const origin = getPortData(company.homePortId);
    const previousRoutes = [...company.activeRoutes];
    const busyShipIndexes = company.fleetVoyages.map((voyage) => voyage.shipIndex);
    const opportunities = getVoyageOpportunities(company, quarter);
    const fleetPlan = origin.isSupplyPort
      ? planAIFleetRoutes(
          company.cash,
          [],
          company.activeRoutes,
          company.fleetShipIds,
          [],
          0,
          busyShipIndexes,
        )
      : planAIFleetRoutes(
          company.cash,
          opportunities.map((opportunity) => ({
            destinationPortId: opportunity.destinationPortId,
            expectedProfit: opportunity.expectedProfit,
            routeLength: opportunity.routeLength,
            requiredCapacity: opportunity.requiredCapacity,
          })),
          company.activeRoutes,
          company.fleetShipIds,
          shipyardsToShips[origin.industryId],
          origin.industry,
          busyShipIndexes,
        );

    company.cash -= fleetPlan.purchaseCost;
    company.fleetShipIds = fleetPlan.fleetShipIds;

    const assignedShipIndexes = new Set(company.fleetVoyages.map((voyage) => voyage.shipIndex));
    fleetPlan.assignments.forEach((assignment) => {
      if (assignedShipIndexes.has(assignment.shipIndex)) return;
      const opportunity = opportunities.find(
        (item) => item.destinationPortId === assignment.destinationPortId,
      );
      if (!opportunity) return;
      const returnDays = getAISeaTravelDays(opportunity.routeLength, assignment.shipId);
      if (!Number.isFinite(returnDays) || returnDays <= 0) return;

      company.fleetVoyages.push({
        shipIndex: assignment.shipIndex,
        shipId: assignment.shipId,
        destinationPortId: assignment.destinationPortId,
        status: 'outbound',
        remainingDays: 0,
        returnDays,
        passengerCount: 0,
        passengerFare: 0,
        passengerCost: 0,
        cargo: [],
        cargoPurchaseCost: 0,
        returnPassengerCount: 0,
        returnPassengerFare: 0,
        returnPassengerCost: 0,
        returnCargo: [],
        returnCargoPurchaseCost: 0,
        freightUnits: 0,
        freightRevenue: 0,
        freightFare: 0,
        returnFreightUnits: 0,
        returnFreightRevenue: 0,
        returnFreightFare: 0,
      });
      assignedShipIndexes.add(assignment.shipIndex);
    });

    return {
      companyId: company.id,
      fleetPurchaseCost: fleetPlan.purchaseCost,
      routesAdded: fleetPlan.routesAdded,
      routesSuspended: fleetPlan.routesSuspended,
      previousRoutes,
    };
  });

/** Rival companies advance existing ships, then dispatch idle vessels each quarter. */
export const runAICompanyQuarter = (quarter: number): void => {
  const quarterReports: AICompanyQuarterlyReport[] = [];

  state.aiCompanies.forEach((company) => {
    const startingCash = company.cash;
    const arrivals = advanceAIFleetVoyages(company);
    let purchaseCost = arrivals.purchaseCost;
    let passengerCost = arrivals.passengerCost;
    let passengersDispatched = arrivals.passengersDispatched;
    let fleetPurchaseCost = 0;
    const origin = getPortData(company.homePortId);
    const previousRoutes = new Set(company.activeRoutes);

    const opportunities = getVoyageOpportunities(company);
    const busyShipIndexes = company.fleetVoyages.map((voyage) => voyage.shipIndex);
    const fleetPlan = origin.isSupplyPort
      ? planAIFleetRoutes(
          company.cash,
          [],
          company.activeRoutes,
          company.fleetShipIds,
          [],
          0,
          busyShipIndexes,
        )
      : planAIFleetRoutes(
          company.cash,
          opportunities.map((opportunity) => ({
            destinationPortId: opportunity.destinationPortId,
            expectedProfit: opportunity.expectedProfit,
            routeLength: opportunity.routeLength,
            requiredCapacity: opportunity.requiredCapacity,
          })),
          company.activeRoutes,
          company.fleetShipIds,
          shipyardsToShips[origin.industryId],
          origin.industry,
          busyShipIndexes,
        );

    fleetPurchaseCost = fleetPlan.purchaseCost;
    company.cash -= fleetPurchaseCost;
    company.fleetShipIds = fleetPlan.fleetShipIds;

    const assignmentByDestination = new Map(
      fleetPlan.assignments.map((assignment) => [
        assignment.destinationPortId,
        assignment,
      ]),
    );
    const selectedOpportunities = opportunities.filter((opportunity) =>
      assignmentByDestination.has(opportunity.destinationPortId),
    );

    const newlyDispatchedVoyages: AICompanyVoyage[] = [];
    selectedOpportunities.forEach((opportunity) => {
      const assignment = assignmentByDestination.get(opportunity.destinationPortId)!;
      const shipCapacity = Math.max(0, shipData[assignment.shipId].capacity - shipData[assignment.shipId].minimumCrew);
      const passengerOperatingCostPerPerson =
        opportunity.routeLength * AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE;
      const affordablePassengerCount = passengerOperatingCostPerPerson > 0
        ? Math.floor(Math.max(0, company.cash) / passengerOperatingCostPerPerson)
        : 0;
      const actualPassengerCount = Math.min(
        opportunity.passengerDemand,
        Math.floor(shipCapacity / AI_PASSENGER_CARGO_UNITS),
        affordablePassengerCount,
      );
      const actualPassengerCost = Math.round(
        opportunity.routeLength * actualPassengerCount *
          AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
      );
      const routeCargoUnits = Math.max(0, Math.min(
        opportunity.freightUnits,
        shipCapacity - actualPassengerCount * AI_PASSENGER_CARGO_UNITS,
      ));
      const cargoPurchaseCost = 0;
      const cargo: Array<{ goodId: TradeGoodId; quantity: number }> = [];

      if (actualPassengerCount > 0) {
        company.cash -= actualPassengerCost;
        purchaseCost += actualPassengerCost;
        passengerCost += actualPassengerCost;
        passengersDispatched += actualPassengerCount;
      }

      if (actualPassengerCount <= 0 && routeCargoUnits <= 0) return;

      const outboundDays = getAISeaTravelDays(
        opportunity.routeLength,
        assignment.shipId,
      );
      if (!Number.isFinite(outboundDays)) return;

      const newVoyage: AICompanyVoyage = {
        shipIndex: assignment.shipIndex,
        shipId: assignment.shipId,
        destinationPortId: opportunity.destinationPortId,
        status: 'outbound',
        remainingDays: outboundDays,
        returnDays: outboundDays,
        passengerCount: actualPassengerCount,
        passengerFare: opportunity.passengerFare,
        passengerCost: actualPassengerCost,
        cargo,
        cargoPurchaseCost,
        returnPassengerCount: 0,
        returnPassengerFare: 0,
        returnPassengerCost: 0,
        returnCargo: [],
        returnCargoPurchaseCost: 0,
        freightUnits: routeCargoUnits,
        freightFare: opportunity.freightFare,
        freightRevenue: routeCargoUnits * opportunity.freightFare,
        returnFreightUnits: 0,
        returnFreightFare: 0,
        returnFreightRevenue: 0,
      };
      company.fleetVoyages.push(newVoyage);
      newlyDispatchedVoyages.push(newVoyage);
    });

    // Rival decisions are made at the same turn boundary as the player's.
    // Newly dispatched ships therefore receive this quarter's 90 travel days,
    // while ships already at sea are advanced only once.
    const newlyAdvanced = advanceAIFleetVoyages(company, newlyDispatchedVoyages);
    arrivals.revenue += newlyAdvanced.revenue;
    arrivals.passengerCount += newlyAdvanced.passengerCount;
    arrivals.passengersDispatched += newlyAdvanced.passengersDispatched;
    arrivals.passengerRevenue += newlyAdvanced.passengerRevenue;
    arrivals.passengerVoyages += newlyAdvanced.passengerVoyages;
    arrivals.cargoUnits += newlyAdvanced.cargoUnits;
    arrivals.voyagesArrived += newlyAdvanced.voyagesArrived;
    arrivals.completedVoyages += newlyAdvanced.completedVoyages;
    purchaseCost += newlyAdvanced.purchaseCost;
    passengerCost += newlyAdvanced.passengerCost;
    passengersDispatched += newlyAdvanced.passengersDispatched;

    const activeVoyages = company.fleetVoyages;
    company.activeRoutes = [...new Set(
      activeVoyages.map((voyage) => voyage.destinationPortId),
    )];
    company.activePassengerRoutes = [...new Set(
      activeVoyages
        .filter((voyage) =>
          (voyage.status === 'outbound' && voyage.passengerCount > 0) ||
          (voyage.status === 'returning' && voyage.returnPassengerCount > 0),
        )
        .map((voyage) => voyage.destinationPortId),
    )];
    company.activeFreightRoutes = [...new Set(
      activeVoyages
        .filter((voyage) => voyage.status === 'outbound' && (voyage.freightUnits ?? 0) > 0 || voyage.status === 'returning' && (voyage.returnFreightUnits ?? 0) > 0)
        .map((voyage) => voyage.destinationPortId),
    )];

    company.passengersCarried += arrivals.passengerCount;
    company.passengerRevenue += arrivals.passengerRevenue;
    company.lastQuarterPassengerCount = arrivals.passengerCount;
    company.lastQuarterPassengerRevenue = arrivals.passengerRevenue;

    const overhead = Math.min(
      Math.max(0, company.cash),
      Math.max(250, Math.round(startingCash * 0.002)),
    );
    company.cash -= overhead;
    const quarterRevenue = arrivals.revenue;
    const profit = calculateAICompanyQuarterProfit(
      quarterRevenue,
      purchaseCost,
      fleetPurchaseCost,
      overhead,
    );

    company.completedVoyages += arrivals.completedVoyages;
    company.totalRevenue += quarterRevenue;
    company.totalProfit += profit;
    company.lastQuarterProfit = profit;

    const fleetCargoCapacity = company.fleetShipIds.reduce(
      (total, shipId) => total + Math.max(0, shipData[shipId].capacity - shipData[shipId].minimumCrew),
      0,
    );
    const routesAdded = company.activeRoutes.filter((id) => !previousRoutes.has(id)).length;
    const routesSuspended = [...previousRoutes].filter(
      (id) => !company.activeRoutes.includes(id),
    ).length;
    const passengersInTransit = company.fleetVoyages.reduce(
      (total, voyage) => total + (
        voyage.status === 'outbound' ? voyage.passengerCount : voyage.returnPassengerCount
      ),
      0,
    );

    quarterReports.push({
      companyId: company.id,
      companyName: company.name,
      quarter,
      completedVoyages: arrivals.completedVoyages,
      purchaseCost: purchaseCost + overhead,
      revenue: quarterRevenue,
      profit,
      closingCash: company.cash,
      passengerCount: arrivals.passengerCount,
      passengerRevenue: arrivals.passengerRevenue,
      passengerCost,
      passengersDispatched,
      passengerVoyages: arrivals.passengerVoyages,
      activeRoutes: company.activeRoutes.length,
      activePassengerRoutes: company.activePassengerRoutes.length,
      activeFreightRoutes: company.activeFreightRoutes.length,
      fleetCapacityShips: company.fleetShipIds.length,
      passengerCapacity: company.fleetShipIds.reduce(
        (total, shipId) =>
          total + Math.floor(Math.max(0, shipData[shipId].capacity - shipData[shipId].minimumCrew) / AI_PASSENGER_CARGO_UNITS),
        0,
      ),
      fleetCargoCapacity,
      fleetPurchaseCost,
      shipsAtSea: company.fleetVoyages.length,
      voyagesArrived: arrivals.voyagesArrived,
      passengersInTransit,
      cargoUnits: arrivals.cargoUnits,
      routesAdded,
      routesSuspended,
    });
  });

  state.aiCompanyQuarterlyReports.unshift(...quarterReports);
  state.aiCompanyQuarterlyReports = state.aiCompanyQuarterlyReports.slice(0, 40);
};
