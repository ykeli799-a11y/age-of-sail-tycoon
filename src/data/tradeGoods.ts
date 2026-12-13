export type TradeGoodId =
  | 'grain' | 'wine' | 'salt' | 'cloth' | 'silk' | 'spices' | 'porcelain' | 'tea'
  | 'amber' | 'furs' | 'oliveOil' | 'marble' | 'dates' | 'ivory' | 'coffee'
  | 'rosewater' | 'gold' | 'dyes' | 'cacao' | 'tobacco' | 'silver' | 'leather'
  | 'ebony' | 'incense' | 'pepper' | 'indigo' | 'cloves' | 'nutmeg';

export interface TradeGood {
  id: TradeGoodId;
  name: string;
  basePrice: number;
  marketFactors: Record<string, number>;
}

const regionalFactors = (cheapMarkets: string[], dearMarkets: string[] = []): Record<string, number> => {
  const factors: Record<string, number> = {};
  for (let market = 1; market <= 13; market += 1) {
    const id = String(market);
    factors[id] = cheapMarkets.includes(id) ? 0.72 : dearMarkets.includes(id) ? 1.42 : 1.08;
  }
  return factors;
};

export const tradeGoods: Record<TradeGoodId, TradeGood> = {
  grain: { id: 'grain', name: '穀物', basePrice: 30, marketFactors: { '1': 0.85, '2': 0.9, '3': 1, '4': 1.15, '5': 1.1, '6': 1.25, '7': 1.2, '8': 1.15, '9': 1.2, '10': 1.1, '11': 1.15, '12': 1.1, '13': 1.05 } },
  wine: { id: 'wine', name: '葡萄酒', basePrice: 75, marketFactors: { '1': 0.8, '2': 1.1, '3': 1, '4': 1.15, '5': 1.2, '6': 1.25, '7': 1.2, '8': 1.2, '9': 1.2, '10': 1.15, '11': 1.25, '12': 1.2, '13': 1.2 } },
  salt: { id: 'salt', name: '食鹽', basePrice: 45, marketFactors: { '1': 1, '2': 0.9, '3': 0.9, '4': 0.85, '5': 1, '6': 1.15, '7': 1.1, '8': 1.1, '9': 1.2, '10': 1.15, '11': 1.2, '12': 1.1, '13': 1.05 } },
  cloth: { id: 'cloth', name: '棉布', basePrice: 110, marketFactors: { '1': 0.9, '2': 1, '3': 1, '4': 1.15, '5': 1.1, '6': 1.2, '7': 1.15, '8': 1.1, '9': 1.15, '10': 1.1, '11': 1.05, '12': 1, '13': 1 } },
  silk: { id: 'silk', name: '絲綢', basePrice: 260, marketFactors: { '1': 1.25, '2': 1.3, '3': 1.2, '4': 1.25, '5': 1.15, '6': 1.2, '7': 1.2, '8': 1.15, '9': 1.1, '10': 1.05, '11': 0.9, '12': 0.85, '13': 0.75 } },
  spices: { id: 'spices', name: '香料', basePrice: 220, marketFactors: { '1': 1.25, '2': 1.35, '3': 1.2, '4': 1.15, '5': 1.1, '6': 1.15, '7': 1.2, '8': 1.15, '9': 1, '10': 0.95, '11': 0.9, '12': 0.8, '13': 0.85 } },
  porcelain: { id: 'porcelain', name: '瓷器', basePrice: 190, marketFactors: { '1': 1.25, '2': 1.3, '3': 1.2, '4': 1.25, '5': 1.15, '6': 1.2, '7': 1.2, '8': 1.15, '9': 1.1, '10': 1.05, '11': 0.95, '12': 0.9, '13': 0.8 } },
  tea: { id: 'tea', name: '茶葉', basePrice: 160, marketFactors: { '1': 1.3, '2': 1.35, '3': 1.25, '4': 1.3, '5': 1.2, '6': 1.25, '7': 1.2, '8': 1.2, '9': 1.15, '10': 1.1, '11': 1, '12': 0.9, '13': 0.8 } },
  amber: { id: 'amber', name: '琥珀', basePrice: 180, marketFactors: regionalFactors(['2'], ['1','3','4','5','6','7','8','9','10','11','12','13']) },
  furs: { id: 'furs', name: '毛皮', basePrice: 210, marketFactors: regionalFactors(['2'], ['1','3','4','5','6','7','8','9','10','11','12','13']) },
  oliveOil: { id: 'oliveOil', name: '橄欖油', basePrice: 95, marketFactors: regionalFactors(['1','3'], ['6','7','8','9','11','12','13']) },
  marble: { id: 'marble', name: '大理石', basePrice: 240, marketFactors: regionalFactors(['3'], ['7','8','9','11','12','13']) },
  dates: { id: 'dates', name: '椰棗', basePrice: 85, marketFactors: regionalFactors(['4','5','10'], ['1','2','3','7','8','11','12','13']) },
  ivory: { id: 'ivory', name: '象牙', basePrice: 320, marketFactors: regionalFactors(['6','9'], ['1','2','3','7','8','11','12','13']) },
  coffee: { id: 'coffee', name: '咖啡', basePrice: 170, marketFactors: regionalFactors(['10'], ['1','2','3','7','8','11','12','13']) },
  rosewater: { id: 'rosewater', name: '玫瑰香水', basePrice: 260, marketFactors: regionalFactors(['5','10'], ['1','2','3','7','8','11','12','13']) },
  gold: { id: 'gold', name: '黃金', basePrice: 480, marketFactors: regionalFactors(['6'], ['1','2','3','7','8','11','12','13']) },
  dyes: { id: 'dyes', name: '染料', basePrice: 140, marketFactors: regionalFactors(['6','11'], ['1','2','3','7','8','12','13']) },
  cacao: { id: 'cacao', name: '可可', basePrice: 150, marketFactors: regionalFactors(['7','8'], ['1','2','3','4','5','11','12','13']) },
  tobacco: { id: 'tobacco', name: '菸草', basePrice: 115, marketFactors: regionalFactors(['7','8'], ['1','2','3','4','5','11','12','13']) },
  silver: { id: 'silver', name: '白銀', basePrice: 360, marketFactors: regionalFactors(['8'], ['1','2','3','4','5','11','12','13']) },
  leather: { id: 'leather', name: '皮革', basePrice: 125, marketFactors: regionalFactors(['8','7'], ['1','2','3','11','12','13']) },
  ebony: { id: 'ebony', name: '黑檀木', basePrice: 230, marketFactors: regionalFactors(['6','9'], ['1','2','3','7','8','11','12','13']) },
  incense: { id: 'incense', name: '乳香', basePrice: 280, marketFactors: regionalFactors(['9','10'], ['1','2','3','7','8','11','12','13']) },
  pepper: { id: 'pepper', name: '胡椒', basePrice: 250, marketFactors: regionalFactors(['11','12'], ['1','2','3','4','5','7','8','13']) },
  indigo: { id: 'indigo', name: '靛藍', basePrice: 190, marketFactors: regionalFactors(['11'], ['1','2','3','4','5','7','8','13']) },
  cloves: { id: 'cloves', name: '丁香', basePrice: 310, marketFactors: regionalFactors(['12'], ['1','2','3','4','5','7','8','13']) },
  nutmeg: { id: 'nutmeg', name: '肉豆蔻', basePrice: 290, marketFactors: regionalFactors(['12'], ['1','2','3','4','5','7','8','13']) },
};

export const getTradePrice = (goodId: TradeGoodId, marketId: string, economy: number, selling: boolean): number => {
  const good = tradeGoods[goodId];
  const regionalFactor = good.marketFactors[marketId] ?? 1;
  const economyFactor = 1.15 - Math.min(1000, Math.max(0, economy)) / 5000;
  const directionFactor = selling ? 0.72 : 1;
  return Math.max(1, Math.round(good.basePrice * regionalFactor * economyFactor * directionFactor));
};
