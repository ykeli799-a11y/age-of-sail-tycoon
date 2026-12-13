import { regularPorts } from '../data/portData';
import { tradeGoods, type TradeGoodId } from '../data/tradeGoods';
import { getPortData } from '../game/port/portUtils';
import state, { type AICompanyQuarterlyReport } from './state';
import { buyMarketBatch, getMarketQuote, sellToMarket } from './tradeMarket';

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
            // A rival can only unload into a city that actually stocks this good.
            // This prevents phantom profits at ports where the cargo has no market.
            if (!sell.specialty && !sell.imported) return null;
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
    });
  });

  state.aiCompanyQuarterlyReports.unshift(...quarterReports);
  state.aiCompanyQuarterlyReports = state.aiCompanyQuarterlyReports.slice(0, 40);
};
