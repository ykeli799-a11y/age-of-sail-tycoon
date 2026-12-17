import { regularPorts } from '../data/portData';
import { shipData } from '../data/shipData';
import { getActiveWorldEvents } from './worldEvents';
import { getSubsidiaryFreightDemandMultiplier } from './actionsSubsidiaries';

export interface FreightTransportQuote {
  originPortId: string;
  destinationPortId: string;
  routeLength: number;
  demandUnits: number;
  shipCapacity: number;
  carriedUnits: number;
  farePerUnit: number;
  revenue: number;
  eventMultiplier: number;
}

/**
 * First-pass freight transport model.
 *
 * Freight is a transport service, not a commodity trade: the company never
 * purchases or resells goods. Industrial strength at the origin and economic
 * strength at the destination create demand; the vessel's hold limits how
 * much can be carried. Values are deliberately centralized here for later
 * balancing against playtest results.
 */
export const getFreightTransportQuote = ({
  originPortId,
  destinationPortId,
  routeLength,
  shipId,
}: {
  originPortId: string;
  destinationPortId: string;
  routeLength: number;
  shipId: string;
}): FreightTransportQuote | undefined => {
  const origin = regularPorts[Number(originPortId) - 1];
  const destination = regularPorts[Number(destinationPortId) - 1];
  const ship = shipData[shipId];

  if (
    !origin ||
    !destination ||
    !ship ||
    originPortId === destinationPortId ||
    !Number.isFinite(routeLength) ||
    routeLength <= 0
  ) return undefined;

  // City industry produces outbound freight; destination economy represents
  // its ability to absorb incoming goods and services.
  const eventDemandFactor = (portId: string): number =>
    getActiveWorldEvents(portId).reduce((factor, event) => {
      switch (event.type) {
        case 'festival': return factor * 1.45;
        case 'fashion': return factor * 1.12;
        case 'disease': return factor * 0.55;
        case 'war': return factor * 0.62;
        case 'storm': return factor * 0.78;
        case 'seaMonster': return factor * 0.84;
        default: return factor;
      }
    }, 1);
  // Apply local and regional events symmetrically at both route endpoints.
  const eventMultiplier = Math.max(0.25, Math.min(2,
    Math.sqrt(eventDemandFactor(originPortId) * eventDemandFactor(destinationPortId)),
  ));
  const baseDemandUnits = Math.max(
    0,
    Math.min(1000, Math.round((origin.industry + destination.economy) / 20)),
  );
  const demandUnits = Math.max(0, Math.min(1000, Math.round(baseDemandUnits * eventMultiplier * getSubsidiaryFreightDemandMultiplier(originPortId))));
  const farePerUnit = Math.max(1, Math.round(routeLength * 0.25));
  const shipCapacity = Math.max(0, ship.capacity - ship.minimumCrew);
  const carriedUnits = Math.min(demandUnits, shipCapacity);

  return {
    originPortId,
    destinationPortId,
    routeLength,
    demandUnits,
    shipCapacity,
    carriedUnits,
    farePerUnit,
    revenue: carriedUnits * farePerUnit,
    eventMultiplier,
  };
};
