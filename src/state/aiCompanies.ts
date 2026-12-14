import { regularPorts } from '../data/portData';
import { shipyardsToShips } from '../data/portShipyardData';
import { shipData } from '../data/shipData';
import { tradeGoods, type TradeGoodId } from '../data/tradeGoods';
import { getPortData } from '../game/port/portUtils';
import { canShipSailRoute } from '../game/world/shipCapabilities';
import { advanceAIVoyage, getAISeaTravelDays, AI_QUARTER_DAYS } from './aiVoyagePhysics';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';
import { getPassengerRouteDistance } from './passengerRoutes';
import { getActiveWorldEvents } from './worldEvents';
import state, {
  type AICompany,
  type AICompanyQuarterlyReport,
  type AICompanyVoyage,
} from './state';
import { buyMarketBatch, getMarketQuote, sellToMarket } from './tradeMarket';
import { planAIFleetRoutes } from './aiRoutePlanner';
import { calculateAICompanyQuarterProfit } from './aiCompanyAccounting';

const AI_PASSENGER_CARGO_UNITS = 4;
const AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE = 0.03;

const getPassengerEventFactor = (portId: string): number =>
  getActiveWorldEvents(portId).reduce((factor, event) => {
    const multiplier: Record<string, number> = {
      festival: 1.45,
      fashion: 1.12,
      disease: 0.55,
      war: 0.62,
      storm: 0.78,
      seaMonster: 0.84,
    };
    return factor * (multiplier[event.type] ?? 1);
  }, 1);

interface AIFreightOpportunity {
  goodId: TradeGoodId;
  buyPrice: number;
  stock: number;
  sellPrice: number;
  margin: number;
}

interface AIVoyageOpportunity {
  destinationPortId: string;
  routeLength: number;
  passengerDemand: number;
  passengerFare: number;
  freight: AIFreightOpportunity[];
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
      ? [shipData[shipId]?.capacity ?? 0]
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
        .map((ship) => shipData[ship.shipId].capacity);
  return Math.max(0, ...ownedCapacity, ...affordableCapacity);
};

const getVoyageOpportunities = (company: AICompany): AIVoyageOpportunity[] => {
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
    ) {
      return [];
    }

    const routeLength = getPassengerRouteDistance(company.homePortId, destinationPortId);
    if (!routeLength || !Number.isFinite(routeLength)) return [];

    const shipCapacity = getMaximumAvailableShipCapacity(company, routeLength);
    if (shipCapacity <= 0) return [];

    const eventMultiplier = Math.sqrt(
      eventMultiplierAtOrigin * getPassengerEventFactor(destinationPortId),
    );
    const demand = getPassengerDemand(
      origin.economy + origin.industry * 0.25,
      port.economy + port.industry * 0.25,
      eventMultiplier,
    );
    const fare = getPassengerFareQuote({
      companyHomePortId: company.homePortId,
      destinationPortId,
      seaRouteDistance: routeLength,
      demandMultiplier: demand.demandMultiplier,
    });
    const passengerCount = Math.min(
      demand.demand,
      Math.floor(shipCapacity / AI_PASSENGER_CARGO_UNITS),
    );
    const passengerRevenue = passengerCount * fare.farePerPassenger;
    const passengerCost = Math.round(
      routeLength * passengerCount * AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
    );

    const cargoCapacity = shipCapacity -
      passengerCount * AI_PASSENGER_CARGO_UNITS;
    const freight = (Object.keys(tradeGoods) as TradeGoodId[])
      .flatMap((goodId) => {
        const buy = getMarketQuote(company.homePortId, goodId);
        if (!buy.available || buy.stock <= 0 || buy.price <= 0) return [];
        const sell = getMarketQuote(destinationPortId, goodId, true);
        const margin = sell.price - buy.price;
        return margin > 0
          ? [{ goodId, buyPrice: buy.price, stock: buy.stock, sellPrice: sell.price, margin }]
          : [];
      })
      .sort((left, right) => right.margin - left.margin);

    let remainingCapacity = cargoCapacity;
    let remainingCash = Math.max(0, company.cash - passengerCost);
    let expectedCargoProfit = 0;
    for (const good of freight) {
      if (remainingCapacity <= 0 || remainingCash < good.buyPrice) break;
      const quantity = Math.min(
        good.stock,
        remainingCapacity,
        Math.floor(remainingCash / good.buyPrice),
      );
      if (quantity <= 0) continue;
      expectedCargoProfit += quantity * good.margin;
      remainingCapacity -= quantity;
      remainingCash -= quantity * good.buyPrice;
    }

    const expectedProfit = passengerRevenue - passengerCost + expectedCargoProfit;
    return expectedProfit > 0
      ? [{
          destinationPortId,
          routeLength,
          passengerDemand: demand.demand,
          passengerFare: fare.farePerPassenger,
          freight,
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
  'returnCargo' | 'returnCargoPurchaseCost'
> => {
  const destination = getPortData(voyage.destinationPortId);
  const home = getPortData(company.homePortId);
  const capacity = shipData[voyage.shipId]?.capacity ?? 0;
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
    };
  }

  const eventMultiplier = Math.sqrt(
    getPassengerEventFactor(voyage.destinationPortId) *
    getPassengerEventFactor(company.homePortId),
  );
  const demand = getPassengerDemand(
    destination.economy + destination.industry * 0.25,
    home.economy + home.industry * 0.25,
    eventMultiplier,
  );
  const fare = getPassengerFareQuote({
    companyHomePortId: company.homePortId,
    destinationPortId: company.homePortId,
    seaRouteDistance: routeLength,
    demandMultiplier: demand.demandMultiplier,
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

  let remainingCapacity = capacity -
    returnPassengerCount * AI_PASSENGER_CARGO_UNITS;
  let remainingCash = Math.max(0, company.cash - returnPassengerCost);
  let returnCargoPurchaseCost = 0;
  const returnCargo: Array<{ goodId: TradeGoodId; quantity: number }> = [];
  const profitableGoods = (Object.keys(tradeGoods) as TradeGoodId[])
    .flatMap((goodId) => {
      const buy = getMarketQuote(voyage.destinationPortId, goodId);
      if (!buy.available || buy.stock <= 0 || buy.price <= 0) return [];
      const sell = getMarketQuote(company.homePortId, goodId, true);
      const margin = sell.price - buy.price;
      return margin > 0
        ? [{ goodId, buyPrice: buy.price, margin }]
        : [];
    })
    .sort((left, right) => right.margin - left.margin);

  for (const good of profitableGoods) {
    if (remainingCapacity <= 0 || remainingCash < good.buyPrice) break;
    const currentBuy = getMarketQuote(voyage.destinationPortId, good.goodId);
    const quantity = Math.min(
      currentBuy.stock,
      remainingCapacity,
      Math.floor(remainingCash / Math.max(1, currentBuy.price)),
    );
    if (quantity <= 0) continue;
    const purchase = buyMarketBatch(
      voyage.destinationPortId,
      good.goodId,
      quantity,
      remainingCash,
    );
    if (!purchase) continue;
    returnCargo.push({ goodId: good.goodId, quantity });
    returnCargoPurchaseCost += purchase.total;
    remainingCash -= purchase.total;
    remainingCapacity -= quantity;
  }

  return {
    returnPassengerCount,
    returnPassengerFare: fare.farePerPassenger,
    returnPassengerCost,
    returnCargo,
    returnCargoPurchaseCost,
  };
};

const advanceAIFleetVoyages = (company: AICompany): AIVoyageQuarterResult => {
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

  company.fleetVoyages.forEach((voyage) => {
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

      current.cargo.forEach(({ goodId, quantity }) => {
        const saleQuote = getMarketQuote(current.destinationPortId, goodId, true);
        const saleRevenue = saleQuote.price * quantity;
        sellToMarket(current.destinationPortId, goodId, quantity);
        company.cash += saleRevenue;
        voyageRevenue += saleRevenue;
        result.cargoUnits += quantity;
      });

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

      current.passengerCount = 0;
      current.passengerFare = 0;
      current.passengerCost = 0;
      current.cargo = [];
      current.cargoPurchaseCost = 0;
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
      current.returnCargo.forEach(({ goodId, quantity }) => {
        const saleQuote = getMarketQuote(company.homePortId, goodId, true);
        const saleRevenue = saleQuote.price * quantity;
        sellToMarket(company.homePortId, goodId, quantity);
        company.cash += saleRevenue;
        returnRevenue += saleRevenue;
        result.cargoUnits += quantity;
      });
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

  company.fleetVoyages = remainingVoyages;
  return result;
};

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

    selectedOpportunities.forEach((opportunity) => {
      const assignment = assignmentByDestination.get(opportunity.destinationPortId)!;
      const shipCapacity = shipData[assignment.shipId].capacity;
      const actualPassengerCount = Math.min(
        opportunity.passengerDemand,
        Math.floor(shipCapacity / AI_PASSENGER_CARGO_UNITS),
      );
      const actualPassengerCost = Math.round(
        opportunity.routeLength * actualPassengerCount *
          AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
      );
      let remainingCapacity =
        shipCapacity - actualPassengerCount * AI_PASSENGER_CARGO_UNITS;
      let routeCargoUnits = 0;
      let cargoPurchaseCost = 0;
      const cargo: Array<{ goodId: TradeGoodId; quantity: number }> = [];

      if (actualPassengerCount > 0) {
        company.cash -= actualPassengerCost;
        purchaseCost += actualPassengerCost;
        passengerCost += actualPassengerCost;
        passengersDispatched += actualPassengerCount;
      }

      for (const good of opportunity.freight) {
        if (remainingCapacity <= 0 || company.cash < good.buyPrice) break;
        const currentBuy = getMarketQuote(company.homePortId, good.goodId);
        const quantity = Math.min(
          currentBuy.stock,
          remainingCapacity,
          Math.floor(company.cash / Math.max(1, currentBuy.price)),
        );
        if (quantity <= 0) continue;

        const purchase = buyMarketBatch(
          company.homePortId,
          good.goodId,
          quantity,
          company.cash,
        );
        if (!purchase) continue;

        company.cash -= purchase.total;
        purchaseCost += purchase.total;
        cargoPurchaseCost += purchase.total;
        cargo.push({ goodId: good.goodId, quantity });
        routeCargoUnits += quantity;
        remainingCapacity -= quantity;
      }

      if (actualPassengerCount <= 0 && routeCargoUnits <= 0) return;

      const outboundDays = getAISeaTravelDays(
        opportunity.routeLength,
        assignment.shipId,
      );
      if (!Number.isFinite(outboundDays)) return;

      company.fleetVoyages.push({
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
      });
    });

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
        .filter((voyage) => voyage.status === 'outbound' && voyage.cargo.length > 0)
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
      (total, shipId) => total + shipData[shipId].capacity,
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
          total + Math.floor(shipData[shipId].capacity / AI_PASSENGER_CARGO_UNITS),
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
