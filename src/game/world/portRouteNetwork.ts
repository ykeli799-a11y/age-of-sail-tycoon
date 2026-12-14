import type { Position } from '../../types';
import { WORLD_MAP_COLUMNS } from '../../constants';
import { markets } from '../../data/portExtraData';
import { regularPorts } from '../../data/portData';
import { findSeaRoute, getSeaRouteLength } from './seaRoute';

// The first playable trade area follows the original map from Northern Europe
// through Iberia and the Mediterranean, including North Africa and the Ottoman ports.
export const ACTIVE_ROUTE_MARKET_IDS = ['1', '2', '3', '4', '5'] as const;
export type ActiveRouteMarketId = (typeof ACTIVE_ROUTE_MARKET_IDS)[number];

export interface RegionalPortNode {
  id: string;
  name: string;
  position: Position;
  marketId: string;
  marketName: string;
}

export interface RegionalSeaRouteRecord {
  fromPortId: string;
  toPortId: string;
  fromName: string;
  toName: string;
  direction: string;
  mapDistance: number;
  seaDistance: number | null;
  routeFound: boolean;
}

export interface RegionalRouteMap {
  tilemapRows: number;
  seaCollisionAt: (position: Position) => boolean;
}

export const getRegionalPorts = (): RegionalPortNode[] =>
  regularPorts.flatMap((port, index) => {
    if (!ACTIVE_ROUTE_MARKET_IDS.includes(port.marketId as ActiveRouteMarketId)) {
      return [];
    }
    return [{
      id: String(index + 1),
      name: port.name,
      position: port.position,
      marketId: port.marketId,
      marketName: markets[port.marketId],
    }];
  });

const wrappedDeltaX = (fromX: number, toX: number): number => {
  const direct = toX - fromX;
  const wrapped = direct > 0
    ? direct - WORLD_MAP_COLUMNS
    : direct + WORLD_MAP_COLUMNS;
  return Math.abs(direct) <= Math.abs(wrapped) ? direct : wrapped;
};

export const getPortDirection = (from: Position, to: Position): string => {
  const dx = wrappedDeltaX(from.x, to.x);
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return '同港';
  const angle = Math.atan2(dx, -dy);
  const directions = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
  const index = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return directions[index];
};

export const getMapDistance = (from: Position, to: Position): number => {
  const dx = wrappedDeltaX(from.x, to.x);
  return Math.hypot(dx, to.y - from.y);
};

/**
 * Calculates routes from the original world map sea collision.
 * Data-only: no ships move and game time does not advance.
 * Each city pair is searched once and stored in both directions.
 */
export const calculateRegionalRouteMatrix = (
  map: RegionalRouteMap,
  ports: RegionalPortNode[] = getRegionalPorts(),
): RegionalSeaRouteRecord[] => {
  const records: RegionalSeaRouteRecord[] = [];

  for (let fromIndex = 0; fromIndex < ports.length; fromIndex += 1) {
    const from = ports[fromIndex];
    for (let toIndex = fromIndex + 1; toIndex < ports.length; toIndex += 1) {
      const to = ports[toIndex];
      // Some narrow regional passages require a much larger A* search than
      // the normal budget. Retry only failed pairs to keep the common case fast.
      const initialRoute = findSeaRoute(
        from.position,
        to.position,
        map.tilemapRows,
        map.seaCollisionAt,
      );
      const route = initialRoute ?? findSeaRoute(
        from.position,
        to.position,
        map.tilemapRows,
        map.seaCollisionAt,
        450000,
      );
      const seaDistance = route && route.length > 1
        ? getSeaRouteLength(route)
        : null;
      const mapDistance = getMapDistance(from.position, to.position);

      records.push({
        fromPortId: from.id,
        toPortId: to.id,
        fromName: from.name,
        toName: to.name,
        direction: getPortDirection(from.position, to.position),
        mapDistance,
        seaDistance,
        routeFound: seaDistance !== null,
      });
      records.push({
        fromPortId: to.id,
        toPortId: from.id,
        fromName: to.name,
        toName: from.name,
        direction: getPortDirection(to.position, from.position),
        mapDistance,
        seaDistance,
        routeFound: seaDistance !== null,
      });
    }
  }

  return records;
};

export const getRegionalRoutePairCount = (
  ports: RegionalPortNode[] = getRegionalPorts(),
): number => ports.length * (ports.length - 1);
