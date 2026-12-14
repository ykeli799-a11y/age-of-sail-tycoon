import { WORLD_MAP_COLUMNS } from '../constants';
import { regularPorts } from '../data/portData';
import { regionalSeaRouteDistances } from '../data/regionalSeaRouteDistances.generated';

const routeLengths = new Map<string, number>(
  regionalSeaRouteDistances.map(({ fromPortId, toPortId, seaDistance }) => [
    `${fromPortId}:${toPortId}`,
    seaDistance,
  ]),
);

export const getPassengerRouteDistance = (
  originPortId: string,
  destinationPortId: string,
): number | undefined => {
  if (!originPortId || !destinationPortId || originPortId === destinationPortId) {
    return undefined;
  }
  return routeLengths.get(`${originPortId}:${destinationPortId}`);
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
