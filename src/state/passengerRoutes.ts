import { WORLD_MAP_COLUMNS } from '../constants';
import { regularPorts } from '../data/portData';
import { getPortData } from '../game/port/portUtils';
import { findSeaRoute, getSeaRouteLength } from '../game/world/seaRoute';
import createMap from '../map';

let routeMap: ReturnType<typeof createMap> | undefined;
const routeLengths = new Map<string, number | null>();

export const getPassengerRouteDistance = (
  originPortId: string,
  destinationPortId: string,
): number | undefined => {
  if (!originPortId || !destinationPortId || originPortId === destinationPortId) {
    return undefined;
  }
  const key = `${originPortId}:${destinationPortId}`;
  if (!routeLengths.has(key)) {
    routeMap = routeMap || createMap([0, 0]);
    const route = findSeaRoute(
      getPortData(originPortId).position,
      getPortData(destinationPortId).position,
      routeMap.tilemapRows,
      routeMap.seaCollisionAt,
    );
    routeLengths.set(key, route && route.length > 1 ? getSeaRouteLength(route) : null);
  }
  return routeLengths.get(key) ?? undefined;
};

export const getApproximatePassengerPortDistance = (
  originPortId: string,
  destinationPortId: string,
): number => {
  const origin = regularPorts[Number(originPortId) - 1];
  const destination = regularPorts[Number(destinationPortId) - 1];
  if (!origin || !destination) return Number.POSITIVE_INFINITY;
  const rawX = Math.abs(origin.position.x - destination.position.x);
  const dx = Math.min(rawX, WORLD_MAP_COLUMNS - rawX);
  return Math.hypot(dx, origin.position.y - destination.position.y);
};
