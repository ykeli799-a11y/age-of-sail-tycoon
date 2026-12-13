
import { regularPorts } from '../data/portData';
import { WORLD_MAP_COLUMNS } from '../constants';
import { tradeGoods, type TradeGoodId } from '../data/tradeGoods';
import { getPortData } from '../game/port/portUtils';
import createMap from '../map';
import { findSeaRoute, getSeaRouteLength } from '../game/world/seaRoute';
import { getPassengerDemand, getPassengerFareQuote } from './passengerFares';
import { getActiveWorldEvents } from './worldEvents';
import state, { type AICompany, type AICompanyQuarterlyReport } from './state';
import { buyMarketBatch, getMarketQuote, sellToMarket } from './tradeMarket';

const AI_PASSENGER_CAPACITY_PER_QUARTER = 90;
const AI_PASSENGERS_PER_ROUTE = 30;
const AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE = 0.03;

let passengerMap: ReturnType<typeof createMap> | undefined;
const passengerRouteLengths = new Map<string, number | null>();

const getApproximateDistance = (fromId: string, toId: string): number => {
  const from = regularPorts[Number(fromId) - 1];
  const to = regularPorts[Number(toId) - 1];
  if (!from || !to) return Number.POSITIVE_INFINITY;
  const rawX = Math.abs(from.position.x - to.position.x);
  const dx = Math.min(rawX, WORLD_MAP_COLUMNS - rawX);
  return Math.hypot(dx, from.position.y - to.position.y);
};

const getPassengerRouteLength = (originPortId: string, destinationPortId: string): number | undefined => {
  const key = `${originPortId}:${destinationPortId}`;
  if (!passengerRouteLengths.has(key)) {
    passengerMap = passengerMap || createMap([0, 0]);
    const route = findSeaRoute(
      getPortData(originPortId).position,
      getPortData(destinationPortId).position,
      passengerMap.tilemapRows,
      passengerMap.seaCollisionAt,
    );
    passengerRouteLengths.set(key, route && route.length > 1 ? getSeaRouteLength(route) : null);
  }
  return passengerRouteLengths.get(key) ?? undefined;
};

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

interface AIPassengerResult {
  passengerCount: number;
  passengerRevenue: number;
  passengerCost: number;
  passengerVoyages: number;
}

/**
 * Rival passenger services settle quarterly, matching the existing AI freight
 * simulation. Each operator prices from its own headquarters and uses actual
 * navigable sea-route distance from the original world map.
 */
const runAICompanyPassengerQuarter = (company: AICompany): AIPassengerResult => {
  const origin = getPortData(company.homePortId);
  if (origin.isSupplyPort) {
    return { passengerCount: 0, passengerRevenue: 0, passengerCost: 0, passengerVoyages: 0 };
  }

  const nearbyDestinations = regularPorts
    .map((port, index) => ({ port, id: String(index + 1) }))
    .filter(({ id }) => id !== company.homePortId && !getPortData(id).isSupplyPort)
    .sort((left, right) =>
      getApproximateDistance(company.homePortId, left.id) -
      getApproximateDistance(company.homePortId, right.id),
    )
    .slice(0, 14);

  const eventMultiplierAtOrigin = getPassengerEventFactor(company.homePortId);
  const opportunities = nearbyDestinations.flatMap(({ port, id }) => {
    const routeLength = getPassengerRouteLength(company.homePortId, id);
    if (!routeLength || !Number.isFinite(routeLength)) return [];
    const eventMultiplier = Math.sqrt(
      eventMultiplierAtOrigin * getPassengerEventFactor(id),
    );
    const demand = getPassengerDemand(
      origin.economy + origin.industry * 0.25,
      port.economy + port.industry * 0.25,
      eventMultiplier,
    );
    const fare = getPassengerFareQuote({
      companyHomePortId: company.homePortId,
      destinationPortId: id,
      seaRouteDistance: routeLength,
      demandMultiplier: demand.demandMultiplier,
    });
    const passengerCount = Math.min(demand.demand, AI_PASSENGERS_PER_ROUTE);
    const revenue = passengerCount * fare.farePerPassenger;
    const cost = Math.round(
      routeLength * passengerCount * AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
    );
    return passengerCount > 0
      ? [{ destinationPortId: id, passengerCount, fare: fare.farePerPassenger, revenue, cost, routeLength }]
      : [];
  }).sort((left, right) =>
    (right.revenue - right.cost) - (left.revenue - left.cost),
  );

  let remainingCapacity = AI_PASSENGER_CAPACITY_PER_QUARTER;
  let passengerCount = 0;
  let passengerRevenue = 0;
  let passengerCost = 0;
  let passengerVoyages = 0;

  opportunities.slice(0, 3).forEach((opportunity) => {
    const count = Math.min(opportunity.passengerCount, remainingCapacity);
    if (count <= 0) return;
    const revenue = count * opportunity.fare;
    const cost = Math.round(
      opportunity.routeLength * count * AI_PASSENGER_OPERATING_COST_PER_PASSENGER_DISTANCE,
    );
    remainingCapacity -= count;
    passengerCount += count;
    passengerRevenue += revenue;
    passengerCost += cost;
    passengerVoyages += 1;
  });

  return { passengerCount, passengerRevenue, passengerCost, passengerVoyages };
};

/**
 * Rival houses settle their books once per quarter.
 * Purchases and sales use the same city inventories and market quotes as the
 * player's trade system, so their activity changes real port stock.
 */
export const runAICompanyQuarter = (quarter: number): void => {
  const quarterReports: AICompanyQuarterlyReport[] = [];

  state.aiCompanies.forEach((company) => {
    const startingCash = company.cash;
    let purchaseCost = 0;
    let revenue = 0;
    let completedVoyages = 0;
    const tradedGoods = new Set<TradeGoodId>();
    const origin = getPortData(company.homePortId);

    if (!origin.isSupplyPort) {
      const opportunities = (Object.keys(tradeGoods) as TradeGoodId[])
        .flatMap((goodId) => {
          const buy = getMarketQuote(company.homePortId, goodId);
          if (!buy.available || buy.stock <= 0 || buy.price <= 0) return [];
          return regularPorts.map((_, index) => {
            const destinationId = String(index + 1);
            if (destinationId === company.homePortId) return null;
            const destination = getPortData(destinationId);
            if (destination.isSupplyPort) return null;
            const sell = getMarketQuote(destinationId, goodId, true);
            return {
              goodId,
              destinationId,
              buyPrice: buy.price,
              stock: buy.stock,
              sellPrice: sell.price,
              margin: sell.price - buy.price,
            };
          }).filter((item): item is NonNullable<typeof item> =>
            item !== null && item.margin > 0);
        })
        .sort((left, right) => right.margin - left.margin);

      for (const opportunity of opportunities) {
        if (completedVoyages >= 3 || tradedGoods.has(opportunity.goodId)) continue;
        const affordable = Math.floor(company.cash / opportunity.buyPrice);
        const quantity = Math.min(40, opportunity.stock, affordable);
        if (quantity <= 0) continue;

        const purchase = buyMarketBatch(
          company.homePortId,
          opportunity.goodId,
          quantity,
          company.cash,
        );
        if (!purchase) continue;

        const saleQuote = getMarketQuote(opportunity.destinationId, opportunity.goodId, true);
        const saleRevenue = saleQuote.price * quantity;
        sellToMarket(opportunity.destinationId, opportunity.goodId, quantity);

        company.cash -= purchase.total;
        company.cash += saleRevenue;
        purchaseCost += purchase.total;
        revenue += saleRevenue;
        completedVoyages += 1;
        tradedGoods.add(opportunity.goodId);
      }
    }

    const passengerResult = runAICompanyPassengerQuarter(company);
    company.cash += passengerResult.passengerRevenue - passengerResult.passengerCost;
    purchaseCost += passengerResult.passengerCost;
    revenue += passengerResult.passengerRevenue;
    completedVoyages += passengerResult.passengerVoyages;
    company.passengersCarried += passengerResult.passengerCount;
    company.passengerRevenue += passengerResult.passengerRevenue;
    company.lastQuarterPassengerCount = passengerResult.passengerCount;
    company.lastQuarterPassengerRevenue = passengerResult.passengerRevenue;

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
      passengerCount: passengerResult.passengerCount,
      passengerRevenue: passengerResult.passengerRevenue,
      passengerCost: passengerResult.passengerCost,
      passengerVoyages: passengerResult.passengerVoyages,
    });
  });

  state.aiCompanyQuarterlyReports.unshift(...quarterReports);
  state.aiCompanyQuarterlyReports = state.aiCompanyQuarterlyReports.slice(0, 40);
};
