import type { Position } from '../../types';

export const provisions = ['water', 'food', 'lumber', 'shot'] as const;
export type Provisions = (typeof provisions)[number];
export type CargoType = Provisions | import('../../data/tradeGoods').TradeGoodId;

interface Cargo {
  type: CargoType;
  quantity: number;
}

export interface Ship {
  id: string;
  operationMode?: 'direct' | 'scheduled';
  scheduledDestinationPortId?: string;
  /** Current port of the ship when it is not at sea. */
  portId?: string;
  name: string;
  crew: number;
  cargo: Cargo[];
  durability: number;
}

interface Fleet {
  position: Position | undefined;
  ships: Ship[];
}

export interface Fleets {
  [key: string]: Fleet;
}

export const fleets: Fleets = {
  '1': {
    position: undefined,
    ships: [],
  },
};
