import { regularPorts } from '../data/portData';
import { shipyardsToShips } from '../data/portShipyardData';
import { shipData } from '../data/shipData';
import { tradeGoods, type TradeGoodId } from '../data/tradeGoods';
import { getPortData } from '../game/port/portUtils';
import { canShipSailRoute } from '../game/world/shipCapabilities';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';
import { getPassengerRouteDistance } from './passengerRoutes';
import { getActiveWorldEvents } from './worldEvents';
import state, { type AICompany, type AICompanyQuarterlyReport } from './state';
import { buyMarketBatch, getMarketQuote, sellToMarket } from './tradeMarket';
import { planAIFleetRoutes } from './aiRoutePlanner';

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
  passengerCount: number;
  passengerFare: number;
  passengerRevenue: number;
  passengerCost: number;
  freight: AIFreightOpportunity[];
  expectedProfit: number;
}

/**
 * A passenger uses four units of a real vessel's hold. The same ship carries
 * the remaining freight, so passengers and goods share one physical capacity.
 */
const getMaximumAvailableShipCapacity = (
  company: AICompany,
  routeLength: number,
): number => {
  const origin = getPortData(company.homePortId);
  const ownedCapacity = (company.fleetShipIds ?? [])
    .filter((shipId) => canShipSailRoute(shipId, routeLength))
    .map((shipId) => shipData[shipId]?.capacity ?? 0);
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

  const eventMultiplierAtOrigin = getPassengerEventFactor(company.homePortId);
  return regularPorts.flatMap((port, index) => {
    const destinationPortId = String(index + 1);
    if (destinationPortId === company.homePortId || getPortData(destinationPortId).isSupplyPort) {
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
    let remainingCash = Math.max(0, company.cash);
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
          passengerCount,
          passengerFare: fare.farePerPassenger,
          passengerRevenue,
          passengerCost,
          freight,
          expectedProfit,
        }]
      : [];
  });
};

/** Rival companies allocate one shared fleet between mixed passenger/freight voyages each quarter. */
export const runAICompanyQuarter = (quarter: number): void => {
  const quarterReports: AICompanyQuarterlyReport[] = [];

  state.aiCompanies.forEach((company) => {
    const startingCash = company.cash;
    let purchaseCost = 0;
    let revenue = 0;
    let completedVoyages = 0;
    let passengerCount = 0;
    let passengerRevenue = 0;
    let passengerCost = 0;
    let cargoUnits = 0;
    let passengerVoyages = 0;
    const origin = getPortData(company.homePortId);

    const opportunities = getVoyageOpportunities(company);
    const fleetPlan = origin.isSupplyPort
      ? planAIFleetRoutes(company.cash, [], company.activeRoutes, company.fleetShipIds, [], 0)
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
        );
    company.cash -= fleetPlan.purchaseCost;
    const assignmentByDestination = new Map(
      fleetPlan.assignments.map((assignment) => [
        assignment.destinationPortId,
        assignment.shipId,
      ]),
    );
    const selectedOpportunities = opportunities.filter((opportunity) =>
      assignmentByDestination.has(opportunity.destinationPortId),
    );

    const activePassengerRoutes: string[] = [];
    const activeFreightRoutes: string[] = [];
    const routeProfit: Record<string, number> = {};

    selectedOpportunities.forEach((opportunity) => {
      const routeStartingRevenue = revenue;
      const routeStartingCost = purchaseCost;
      let routeCargoUnits = 0;
      const assignedShipId = assignmentByDestination.get(opportunity.destinationPortId)!;
      const shipCapacity = shipData[assignedShipId].capacity;
      const actualPassengerCount = Math.min(
        opportunity.passengerDemand,
        Math.floor(shipCapacity / AI_PASSENGER_CARGO_UNITS),
      );
      const actualPassengerRevenue = actualPassengerCount * opportunity.passengerFare;
      const actualPassengerCost = Math.round(
        opportunity.routeLength * actualPassengerCount *
          AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
      );

      if (actualPassengerCount > 0) {
        passengerCount += actualPassengerCount;
        passengerRevenue += actualPassengerRevenue;
        passengerCost += actualPassengerCost;
        revenue += actualPassengerRevenue;
        purchaseCost += actualPassengerCost;
        company.cash += actualPassengerRevenue - actualPassengerCost;
        passengerVoyages += 1;
        activePassengerRoutes.push(opportunity.destinationPortId);
      }

      let remainingCapacity = shipCapacity -
        actualPassengerCount * AI_PASSENGER_CARGO_UNITS;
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

        const saleQuote = getMarketQuote(opportunity.destinationPortId, good.goodId, true);
        const saleRevenue = saleQuote.price * quantity;
        sellToMarket(opportunity.destinationPortId, good.goodId, quantity);

        company.cash -= purchase.total;
        company.cash += saleRevenue;
        purchaseCost += purchase.total;
        revenue += saleRevenue;
        cargoUnits += quantity;
        routeCargoUnits += quantity;
        remainingCapacity -= quantity;
      }

      if (routeCargoUnits > 0) {
        activeFreightRoutes.push(opportunity.destinationPortId);
      }
      if (actualPassengerCount > 0 || routeCargoUnits > 0) {
        completedVoyages += 1;
      }
      routeProfit[opportunity.destinationPortId] =
        (revenue - routeStartingRevenue) - (purchaseCost - routeStartingCost);
    });

    company.fleetShipIds = fleetPlan.fleetShipIds;
    company.activeRoutes = fleetPlan.activeRoutes;
    company.activePassengerRoutes = activePassengerRoutes;
    company.activeFreightRoutes = activeFreightRoutes;
    company.passengerRouteProfit = Object.fromEntries(
      activePassengerRoutes.map((destinationId) => [
        destinationId,
        routeProfit[destinationId] ?? 0,
      ]),
    );
    company.passengersCarried += passengerCount;
    company.passengerRevenue += passengerRevenue;
    company.lastQuarterPassengerCount = passengerCount;
    company.lastQuarterPassengerRevenue = passengerRevenue;

    // Quarterly administration and maintenance prevent unbounded passive growth.
    const overhead = Math.min(company.cash, Math.max(250, Math.round(startingCash * 0.002)));
    company.cash -= overhead;
    const profit = revenue - purchaseCost - overhead;

    company.completedVoyages += completedVoyages;
    company.totalRevenue += revenue;
    company.totalProfit += profit;
    company.lastQuarterProfit = profit;

    quarterReports.push({
      companyId: company.id,
      companyName: company.name,
      quarter,
      completedVoyages,
      purchaseCost: purchaseCost + overhead,
      revenue,
      profit,
      closingCash: company.cash,
      passengerCount,
      passengerRevenue,
      passengerCost,
      passengerVoyages,
      activeRoutes: fleetPlan.activeRoutes.length,
      activePassengerRoutes: activePassengerRoutes.length,
      activeFreightRoutes: activeFreightRoutes.length,
      fleetCapacityShips: fleetPlan.fleetCapacityShips,
      passengerCapacity: fleetPlan.fleetShipIds.reduce(
        (total, shipId) => total + Math.floor(shipData[shipId].capacity / AI_PASSENGER_CARGO_UNITS),
        0,
      ),
      fleetCargoCapacity: fleetPlan.fleetCargoCapacity,
      fleetPurchaseCost: fleetPlan.purchaseCost,
      cargoUnits,
      routesAdded: fleetPlan.routesAdded,
      routesSuspended: fleetPlan.routesSuspended,
    });
  });

  state.aiCompanyQuarterlyReports.unshift(...quarterReports);
  state.aiCompanyQuarterlyReports = state.aiCompanyQuarterlyReports.slice(0, 40);
};
