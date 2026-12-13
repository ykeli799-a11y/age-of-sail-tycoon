import { beforeEach, describe, expect, test, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => {} } });
});

describe('port-specific trade markets', () => {
  test('assigns regional specialties and keeps each port inventory separate', async () => {
    const { default: state } = await import('./state');
    const { getMarketQuote } = await import('./tradeMarket');

    const lisbonWine = getMarketQuote('1', 'wine');
    const veniceWine = getMarketQuote('14', 'wine');
    const farEastSilk = getMarketQuote('95', 'silk');

    expect(lisbonWine.specialty).toBe(true);
    expect(lisbonWine.accepts).toBe(true);
    expect(getMarketQuote('1', 'silk').available).toBe(false);
    expect(getMarketQuote('1', 'silk').accepts).toBe(true);
    expect(veniceWine.stock).toBeGreaterThanOrEqual(0);
    expect(farEastSilk.specialty).toBe(true);
    expect(farEastSilk.accepts).toBe(true);
    expect(state.tradeMarketStocks['1']).toBeDefined();
    expect(state.tradeMarketStocks['14']).toBeDefined();
    expect(state.tradeMarketStocks['1']).not.toBe(state.tradeMarketStocks['14']);
  });

  test('commerce investment unlocks imported goods in a city market', async () => {
    const { default: state } = await import('./state');
    const { getMarketQuote, getTradeInvestmentInfo } = await import('./tradeMarket');

    const athensId = '17';
    const lowCommercePortId = '5';
    const athensInvestment = getTradeInvestmentInfo(athensId);
    const lowCommerceInvestment = getTradeInvestmentInfo(lowCommercePortId);

    expect(athensInvestment.target).toBeLessThan(lowCommerceInvestment.target);
    expect(getMarketQuote(athensId, 'pepper').accepts).toBe(true);
    expect(getMarketQuote(athensId, 'pepper').available).toBe(false);

    state.tradeInvestments[athensId] = Math.ceil(athensInvestment.target * 0.6);
    expect(getTradeInvestmentInfo(athensId).progress).toBeGreaterThanOrEqual(60);
    expect(getMarketQuote(athensId, 'pepper').accepts).toBe(true);
    expect(getMarketQuote(athensId, 'pepper').imported).toBe(true);
    expect(getMarketQuote(athensId, 'pepper').stock).toBeGreaterThan(0);
  });

  test('buying reduces local stock and changes the local quote', async () => {
    const { default: state } = await import('./state');
    const { getMarketQuote, buyFromMarket, clearMarketPriceSession } = await import('./tradeMarket');

    const before = getMarketQuote('1', 'wine');
    expect(buyFromMarket('1', 'wine', 1)).toBe(true);
    const duringSession = getMarketQuote('1', 'wine');

    expect(duringSession.stock).toBe(before.stock - 1);
    expect(duringSession.price).toBe(before.price);
    expect(state.tradeMarketStocks['1'].wine.stock).toBe(duringSession.stock);

    clearMarketPriceSession('1');
    const afterSession = getMarketQuote('1', 'wine');
    expect(afterSession.price).toBeGreaterThanOrEqual(before.price);
  });

  test('bulk purchase applies one aggregate stock adjustment after one quoted price', async () => {
    const { getMarketQuote, buyMarketBatch, clearMarketPriceSession } = await import('./tradeMarket');

    const quantity = 20;
    const before = getMarketQuote('1', 'wine');
    const lockedUnitPrice = before.price;
    const lockedTotal = lockedUnitPrice * quantity;

    // All 20 units use the same pre-transaction price. Only after the full
    // batch succeeds does the market reduce stock and calculate a new quote.
    const purchase = buyMarketBatch('1', 'wine', quantity, lockedTotal);
    expect(purchase).toEqual({
      unitPrice: lockedUnitPrice,
      quantity,
      total: lockedTotal,
    });
    const duringSession = getMarketQuote('1', 'wine');

    expect(duringSession.stock).toBe(before.stock - quantity);
    expect(duringSession.price).toBe(lockedUnitPrice);

    clearMarketPriceSession('1');
    const afterSession = getMarketQuote('1', 'wine');
    expect(afterSession.price).toBeGreaterThanOrEqual(before.price);
  });

  test('selling adds stock only at ports that accept the good', async () => {
    const { getMarketQuote, sellToMarket } = await import('./tradeMarket');
    const before = getMarketQuote('1', 'wine');
    sellToMarket('1', 'wine', 7);
    const after = getMarketQuote('1', 'wine');
    expect(after.stock).toBe(before.stock + 7);

    const unsupportedBefore = getMarketQuote('1', 'silk').stock;
    expect(getMarketQuote('1', 'silk').accepts).toBe(true);
    sellToMarket('1', 'silk', 7);
    expect(getMarketQuote('1', 'silk').stock).toBe(unsupportedBefore);
  });

  test('daily market update replenishes specialty stock', async () => {
    const { default: state } = await import('./state');
    const { getMarketQuote, advanceTradeMarketDay } = await import('./tradeMarket');
    const before = getMarketQuote('1', 'wine').stock;
    state.timePassed += 1440;
    advanceTradeMarketDay();
    const after = getMarketQuote('1', 'wine').stock;
    expect(after).toBeGreaterThanOrEqual(before + 4);
  });

  test('recovers when a saved port market is null or malformed', async () => {
    const { default: state } = await import('./state');
    const { getMarketQuote } = await import('./tradeMarket');

    state.tradeMarketStocks['1'] = null as unknown as typeof state.tradeMarketStocks[string];

    const quote = getMarketQuote('1', 'amber');

    expect(Number.isFinite(quote.price)).toBe(true);
    expect(Number.isFinite(quote.stock)).toBe(true);
    expect(state.tradeMarketStocks['1'].amber).toBeDefined();
  });

  test('migrates older saved markets when new trade goods are queried', async () => {
    const { default: state } = await import('./state');
    const { getMarketQuote } = await import('./tradeMarket');

    state.tradeMarketStocks['1'] = {
      wine: { stock: 73, capacity: 180, specialty: true },
      grain: { stock: 21, capacity: 120, specialty: false },
    };

    const migratedQuote = getMarketQuote('1', 'amber');

    expect(state.tradeMarketStocks['1'].wine.stock).toBe(73);
    expect(state.tradeMarketStocks['1'].grain.stock).toBe(0);
    expect(state.tradeMarketStocks['1'].amber).toBeDefined();
    expect(Number.isFinite(migratedQuote.stock)).toBe(true);
  });

});

describe('city production and demand rules', () => {
  test('only locally produced or invested goods can be bought, but all goods can be sold', async () => {
    const { getMarketQuote } = await import('./tradeMarket');
    const london = getMarketQuote('30', 'pepper');
    expect(london.accepts).toBe(true);
    expect(london.available).toBe(false);
    expect(getMarketQuote('30', 'furs').available).toBe(true);
  });

  test('origin markets price their own goods lower and missing categories higher', async () => {
    const { getMarketQuote } = await import('./tradeMarket');
    const pepperOrigin = getMarketQuote('88', 'pepper');
    const pepperFarMarket = getMarketQuote('1', 'pepper');
    expect(pepperOrigin.price).toBeLessThan(pepperFarMarket.price);
    const localWine = getMarketQuote('1', 'wine');
    const importedSpice = getMarketQuote('1', 'pepper');
    expect(localWine.price).toBeLessThan(importedSpice.price);
  });

  test('higher commercial and industrial development expands market supply capacity', async () => {
    const { getMarketQuote } = await import('./tradeMarket');
    const highDevelopment = getMarketQuote('1', 'wine');
    const lowDevelopment = getMarketQuote('2', 'furs');
    expect(highDevelopment.capacity).toBeGreaterThan(lowDevelopment.capacity);
  });
});
