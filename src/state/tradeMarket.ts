import state from './state';
import { getTradePrice, tradeGoods, TradeGoodId } from '../data/tradeGoods';
import { regularPorts } from '../data/portData';
import { getPortData } from '../game/port/portUtils';
import { getWorldEventPriceMultiplier, getWorldEventStockMultiplier } from './worldEvents';

export interface MarketQuote {
  price: number;
  stock: number;
  capacity: number;
  specialty: boolean;
  imported: boolean;
  accepts: boolean;
  available: boolean;
}

const marketSpecialties: Record<string, TradeGoodId[]> = {
  '1': ['wine', 'cloth', 'oliveOil'],
  '2': ['amber', 'furs', 'grain'],
  '3': ['wine', 'salt', 'oliveOil', 'marble'],
  '4': ['salt', 'spices', 'dates'],
  '5': ['cloth', 'spices', 'dates', 'rosewater'],
  '6': ['salt', 'spices', 'ivory', 'ebony'],
  '7': ['grain', 'spices', 'cacao', 'tobacco', 'leather'],
  '8': ['grain', 'spices', 'cacao', 'silver', 'leather'],
  '9': ['spices', 'salt', 'ivory', 'ebony', 'incense'],
  '10': ['spices', 'cloth', 'dates', 'coffee', 'rosewater', 'incense'],
  '11': ['cloth', 'spices', 'pepper', 'indigo', 'dyes'],
  '12': ['spices', 'tea', 'pepper', 'cloves', 'nutmeg'],
  '13': ['silk', 'porcelain', 'tea'],
};
const portSpecialties: Record<string, TradeGoodId[]> = {
  '1': ['wine', 'salt'],
  '2': ['wine'],
  '3': ['cloth', 'spices'],
  '8': ['wine', 'salt'],
  '9': ['cloth'],
  '14': ['silk', 'spices'],
  '19': ['grain', 'cloth'],
  '30': ['cloth'],
  '34': ['cloth', 'grain'],
  '58': ['wine'],
  '84': ['tea', 'spices'],
  '87': ['spices'],
  '95': ['silk', 'porcelain'],
  '96': ['silk', 'porcelain', 'tea'],
  '100': ['porcelain', 'tea'],
};
const industrySpecialties: Record<string, TradeGoodId[]> = {
  '1': ['wine', 'cloth'], '2': ['grain', 'cloth'], '3': ['cloth', 'silk'],
  '4': ['wine', 'salt'], '5': ['wine', 'cloth'], '6': ['salt', 'spices'],
  '7': ['spices', 'tea'], '8': ['grain', 'spices'], '9': ['silk', 'porcelain'],
  '10': ['silk', 'porcelain'], '11': ['grain', 'spices'],
};

const hash = (value: string): number => {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
};

export const getPortSpecialties = (portId: string): Set<TradeGoodId> => {
  const port = regularPorts[Number(portId) - 1];
  const marketId = port?.marketId ?? '1';
  const industryId = port?.industryId ?? '1';
  return new Set<TradeGoodId>([
    ...(marketSpecialties[marketId] || []),
    ...(industrySpecialties[industryId] || []),
    ...(portSpecialties[portId] || []),
  ]);
};

export const TRADE_INVESTMENT_STEP = 10000;
const MAX_IMPORT_GOODS = 5;

export interface TradeInvestmentInfo {
  invested: number;
  target: number;
  progress: number;
  unlockedGoods: TradeGoodId[];
  nextGood: TradeGoodId | null;
  nextUnlockPercent: number | null;
}

// Investment establishes import links to other trading regions. The list is
// intentionally regional: investment expands a city's market, but does not make
// every product available everywhere.
const marketImportRoutes: Record<string, TradeGoodId[]> = {
  '1': ['spices', 'pepper', 'silk', 'porcelain', 'tea'],
  '2': ['wine', 'spices', 'silk', 'porcelain', 'coffee'],
  '3': ['pepper', 'tea', 'silk', 'porcelain', 'cloves'],
  '4': ['coffee', 'incense', 'pepper', 'silk', 'tea'],
  '5': ['pepper', 'tea', 'silk', 'porcelain', 'cloves'],
  '6': ['cloth', 'coffee', 'dates', 'spices', 'porcelain'],
  '7': ['silver', 'silk', 'porcelain', 'tea', 'spices'],
  '8': ['silk', 'tea', 'porcelain', 'spices', 'coffee'],
  '9': ['pepper', 'tea', 'silk', 'porcelain', 'coffee'],
  '10': ['tea', 'pepper', 'silk', 'porcelain', 'cloves'],
  '11': ['porcelain', 'tea', 'cloves', 'nutmeg', 'silk'],
  '12': ['porcelain', 'silk', 'tea', 'coffee', 'dates'],
  '13': ['pepper', 'spices', 'coffee', 'incense', 'oliveOil'],
};

const getImportCandidates = (portId: string): TradeGoodId[] => {
  const port = regularPorts[Number(portId) - 1];
  if (!port) return [];
  const localGoods = getPortSpecialties(portId);
  return (marketImportRoutes[port.marketId] || [])
    .filter((goodId) => !localGoods.has(goodId))
    .filter((goodId) => {
      const factors = Object.values(tradeGoods[goodId].marketFactors);
      const localFactor = tradeGoods[goodId].marketFactors[port.marketId] ?? 1;
      return localFactor - Math.min(...factors) >= 0.25 && localFactor >= 1.05;
    })
    .slice(0, MAX_IMPORT_GOODS);
};

export const getTradeInvestmentInfo = (portId: string): TradeInvestmentInfo => {
  const port = regularPorts[Number(portId) - 1];
  const investedValue = state.tradeInvestments[portId];
  const invested = Number.isFinite(investedValue) ? Math.max(0, investedValue) : 0;
  // More commercial cities need less capital to establish an import network.
  const commerce = Math.max(0, Math.min(1000, port?.economy ?? 0));
  const target = Math.round(100000 * (1.3 - commerce / 1000));
  const progress = Math.min(100, (invested / Math.max(1, target)) * 100);
  const candidates = getImportCandidates(portId);
  const unlockedCount = Math.min(
    candidates.length,
    Math.floor(progress / (100 / Math.max(1, candidates.length))),
  );
  return {
    invested,
    target,
    progress,
    unlockedGoods: candidates.slice(0, unlockedCount),
    nextGood: candidates[unlockedCount] ?? null,
    nextUnlockPercent: candidates[unlockedCount]
      ? ((unlockedCount + 1) / Math.max(1, candidates.length)) * 100
      : null,
  };
};

export const getPortImportedGoods = (portId: string): Set<TradeGoodId> =>
  new Set(getTradeInvestmentInfo(portId).unlockedGoods);

const createMarketEntry = (
  portId: string,
  goodId: TradeGoodId,
  availableGoods: Set<TradeGoodId>,
  localGoods: Set<TradeGoodId>,
) => {
  const seed = hash(portId + ':' + goodId);
  const specialty = availableGoods.has(goodId);
  const local = localGoods.has(goodId);
  const port = regularPorts[Number(portId) - 1];
  const industry = port?.industry ?? 0;
  const commerce = port?.economy ?? 0;
  const capacity = specialty
    ? (local ? 130 : 75)
      + Math.floor(industry * (local ? 0.1 : 0.055))
      + Math.floor(commerce * (local ? 0.07 : 0.035))
      + seed % 61
    : 0;
  const stock = specialty
    ? Math.floor(capacity * (local ? 0.68 + (seed % 25) / 100 : 0.42 + (seed % 24) / 100))
    : 0;
  return { stock, capacity, specialty };
};

// Saves made before new trade goods were added contain only the old goods.
// Migrate each port lazily, preserving every existing stock value and creating
// deterministic starting stock only for goods absent from that save.
const getPortMarket = (portId: string) => {
  const savedMarket: unknown = state.tradeMarketStocks[portId];
  const market: Record<string, { stock: number; capacity: number; specialty: boolean }> =
    savedMarket && typeof savedMarket === 'object' && !Array.isArray(savedMarket)
      ? savedMarket as Record<string, { stock: number; capacity: number; specialty: boolean }>
      : {};
  const specialties = getPortSpecialties(portId);
  const importedGoods = getPortImportedGoods(portId);
  const availableGoods = new Set<TradeGoodId>([...specialties, ...importedGoods]);
  (Object.keys(tradeGoods) as TradeGoodId[]).forEach((goodId) => {
    const entry = market[goodId];
    if (
      !entry ||
      !Number.isFinite(entry.stock) ||
      !Number.isFinite(entry.capacity) ||
      typeof entry.specialty !== 'boolean' ||
      entry.specialty !== availableGoods.has(goodId) ||
      (!availableGoods.has(goodId) && entry.stock > 0)
    ) {
      // Old saves may contain every good at every port. Rebuild entries whose
      // regional availability no longer matches the port's local production.
      market[goodId] = createMarketEntry(portId, goodId, availableGoods, specialties);
    }
  });
  state.tradeMarketStocks[portId] = market;
  return market;
};

// A port keeps each good's quoted unit price fixed for the entire shopping
// session. Stock still decreases after every purchase, but prices are refreshed
// only when the player leaves the market or dispatches the ship.
const lockedPrices = new Map<string, number>();

export const clearMarketPriceSession = (portId: string): void => {
  const prefix = `${portId}:`;
  for (const key of lockedPrices.keys()) {
    if (key.startsWith(prefix)) lockedPrices.delete(key);
  }
};

const tradeGoodCategories: Record<TradeGoodId, string> = {
  grain: '糧食', wine: '飲食', salt: '飲食', cloth: '紡織', silk: '紡織',
  spices: '香料', porcelain: '工藝', tea: '飲食', amber: '奢侈品',
  furs: '紡織', oliveOil: '飲食', marble: '礦產', dates: '糧食',
  ivory: '奢侈品', coffee: '飲食', rosewater: '奢侈品', gold: '礦產',
  dyes: '染料', cacao: '飲食', tobacco: '飲食', silver: '礦產',
  leather: '紡織', ebony: '木材', incense: '香料', pepper: '香料',
  indigo: '染料', cloves: '香料', nutmeg: '香料',
};

export const getTradeGoodCategory = (goodId: TradeGoodId): string =>
  tradeGoodCategories[goodId];

export const getMarketQuote = (portId: string, goodId: TradeGoodId, selling = false): MarketQuote => {
  const port = getPortData(portId);
  const entry = getPortMarket(portId)[goodId];
  const localGoods = getPortSpecialties(portId);
  const importedGoods = getPortImportedGoods(portId);
  const stockRatio = entry.capacity > 0
    ? Math.min(1.5, entry.stock / Math.max(1, entry.capacity))
    : 0.65;
  const scarcityFactor = Math.max(0.62, Math.min(2.15, 1.82 - stockRatio * 1.18));
  const day = Math.floor(state.timePassed / 1440);
  const wave = 1 + Math.sin((day + hash(`${portId}:${goodId}`) % 31) * 0.47) * 0.06;
  const base = port.isSupplyPort
    ? tradeGoods[goodId].basePrice
    : getTradePrice(goodId, port.marketId, port.economy, false);
  const category = tradeGoodCategories[goodId];
  const cityHasCategory = [...localGoods].some((localGood) => tradeGoodCategories[localGood] === category);
  // Locally produced goods are cheaper; missing product categories command a premium.
  const productionFactor = localGoods.has(goodId) ? 0.78 : 1.12;
  const demandFactor = cityHasCategory ? 1 : 1.28;
  const calculatedPrice = Math.max(1, Math.round(base * scarcityFactor * productionFactor * demandFactor * wave));
  const quoteKey = `${portId}:${goodId}`;
  if (!lockedPrices.has(quoteKey)) lockedPrices.set(quoteKey, calculatedPrice);
  const buyPrice = lockedPrices.get(quoteKey)!;
  const eventMultiplier = getWorldEventPriceMultiplier(portId, category);
  const eventAdjustedPrice = Math.max(1, Math.round(buyPrice * eventMultiplier));
  return {
    price: selling ? Math.max(1, Math.round(eventAdjustedPrice * 0.72)) : eventAdjustedPrice,
    stock: entry.stock,
    capacity: entry.capacity,
    specialty: localGoods.has(goodId),
    imported: importedGoods.has(goodId),
    // Every ordinary trade port buys every trade good; production only limits purchases.
    accepts: !port.isSupplyPort,
    available: entry.specialty && entry.stock > 0,
  };
};

export interface MarketBatchPurchase {
  unitPrice: number;
  quantity: number;
  total: number;
}

/**
 * A purchase is one market transaction: capture one unit price, calculate the
 * whole batch total, then change stock once after every validation succeeds.
 */
export const buyMarketBatch = (
  portId: string,
  goodId: TradeGoodId,
  quantity: number,
  maxTotal = Number.POSITIVE_INFINITY,
): MarketBatchPurchase | null => {
  if (!Number.isInteger(quantity) || quantity <= 0) return null;
  const quote = getMarketQuote(portId, goodId);
  if (!quote.available || quote.stock < quantity) return null;

  const unitPrice = quote.price;
  const total = unitPrice * quantity;
  if (total > maxTotal) return null;

  getPortMarket(portId)[goodId].stock -= quantity;
  return { unitPrice, quantity, total };
};

export const buyFromMarket = (portId: string, goodId: TradeGoodId, quantity: number): boolean =>
  buyMarketBatch(portId, goodId, quantity) !== null;

export const sellToMarket = (portId: string, goodId: TradeGoodId, quantity: number): void => {
  if (!Number.isFinite(quantity) || quantity <= 0) return;
  const entry = getPortMarket(portId)[goodId];
  // Sold goods are accepted everywhere, but do not become locally purchasable:
  // only production and completed import investment unlock a city's supply.
  if (!entry.specialty) return;
  entry.stock = Math.min(Math.floor(entry.capacity * 1.5), entry.stock + quantity);
};

export const advanceTradeMarketDay = (): void => {
  Object.entries(state.tradeMarketStocks).forEach(([portId, entries]) => {
    const port = getPortData(portId);
    const city = regularPorts[Number(portId) - 1];
    if (port.isSupplyPort || !city) return;
    (Object.keys(tradeGoods) as TradeGoodId[]).forEach((goodId) => {
      const entry = entries[goodId];
      if (!entry || !entry.specialty) return;
      const imported = getPortImportedGoods(portId).has(goodId);
      const day = Math.floor(state.timePassed / 1440);

      // Industry is the city's production capacity; commerce is the size and
      // activity of its market. Both are taken from the original city data.
      // Local specialties are produced faster than goods brought in by trade.
      const production = imported
        ? 1 + Math.floor(city.industry / 220) + Math.floor(city.economy / 400)
        : 3 + Math.floor(city.industry / 85);
      const eventAdjustedProduction = Math.floor(
        production * getWorldEventStockMultiplier(portId),
      );

      // Larger commercial centres consume more goods. The small deterministic
      // variation keeps two adjacent days from looking like a fixed formula.
      const dailyDemand = 1 + Math.floor(city.economy / 250)
        + (hash(`${portId}:${goodId}:${day}`) % 4);
      entry.stock = Math.min(
        entry.capacity,
        Math.max(0, entry.stock + eventAdjustedProduction - dailyDemand),
      );
    });
  });
};
