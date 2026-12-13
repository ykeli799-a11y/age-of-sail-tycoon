import { regularPorts } from '../data/portData';
import { tradeGoods, type TradeGoodId } from '../data/tradeGoods';
import { getPortData } from '../game/port/portUtils';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';
import { getPassengerRouteDistance } from './passengerRoutes';
import { getActiveWorldEvents } from './worldEvents';
import state, { type AICompany, type AICompanyQuarterlyReport } from './state';
import { buyMarketBatch, getMarketQuote, sellToMarket } from './tradeMarket';
import { planAIFleetRoutes } from './aiRoutePlanner';

const AI_SHIP_CARGO_CAPACITY = 40;
const AI_PASSENGER_CARGO_UNITS = 4;
const AI_PASSENGER_SEATS_PER_SHIP = Math.floor(
  AI_SHIP_CARGO_CAPACITY / AI_PASSENGER_CARGO_UNITS,
);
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
  passengerCount: number;
  passengerFare: number;
  passengerRevenue: number;
  passengerCost: number;
  freight: AIFreightOpportunity[];
  expectedProfit: number;
}

/**
 * Each rival ship has one shared 40-unit hold. A passenger uses four units,
 * leaving the remainder for freight on the same voyage. A destination is one
 * fleet route regardless of whether it carries passengers, goods, or both.
 */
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
    const passengerCount = Math.min(demand.demand, AI_PASSENGER_SEATS_PER_SHIP);
    const passengerRevenue = passengerCount * fare.farePerPassenger;
    const passengerCost = Math.round(
      routeLength * passengerCount * AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
    );

    const cargoCapacity = AI_SHIP_CARGO_CAPACITY -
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
    let freightVoyages = 0;
    let passengerVoyages = 0;
    const origin = getPortData(company.homePortId);

    const opportunities = getVoyageOpportunities(company);
    const fleetPlan = origin.isSupplyPort
      ? planAIFleetRoutes(company.cash, [], company.activeRoutes)
      : planAIFleetRoutes(
          company.cash,
          opportunities.map((opportunity) => ({
            destinationPortId: opportunity.destinationPortId,
            expectedProfit: opportunity.expectedProfit,
          })),
          company.activeRoutes,
        );
    const selectedRoutes = new Set(fleetPlan.activeRoutes);
    const selectedOpportunities = opportunities.filter((opportunity) =>
      selectedRoutes.has(opportunity.destinationPortId),
    );

    const activePassengerRoutes: string[] = [];
    const activeFreightRoutes: string[] = [];
    const routeProfit: Record<string, number> = {};

    selectedOpportunities.forEach((opportunity) => {
      const routeStartingRevenue = revenue;
      const routeStartingCost = purchaseCost;
      let routeCargoUnits = 0;

      if (opportunity.passengerCount > 0) {
        passengerCount += opportunity.passengerCount;
        passengerRevenue += opportunity.passengerRevenue;
        passengerCost += opportunity.passengerCost;
        revenue += opportunity.passengerRevenue;
        purchaseCost += opportunity.passengerCost;
        company.cash += opportunity.passengerRevenue - opportunity.passengerCost;
        passengerVoyages += 1;
        activePassengerRoutes.push(opportunity.destinationPortId);
      }

      let remainingCapacity = AI_SHIP_CARGO_CAPACITY -
        opportunity.passengerCount * AI_PASSENGER_CARGO_UNITS;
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
        freightVoyages += 1;
      }
      if (opportunity.passengerCount > 0 || routeCargoUnits > 0) {
        completedVoyages += 1;
      }
      routeProfit[opportunity.destinationPortId] =
        (revenue - routeStartingRevenue) - (purchaseCost - routeStartingCost);
    });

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
      passengerCapacity: fleetPlan.fleetCapacityShips * AI_PASSENGER_SEATS_PER_SHIP,
      cargoUnits,
      routesAdded: fleetPlan.routesAdded,
      routesSuspended: fleetPlan.routesSuspended,
    });
  });

  state.aiCompanyQuarterlyReports.unshift(...quarterReports);
  state.aiCompanyQuarterlyReports = state.aiCompanyQuarterlyReports.slice(0, 40);
};
