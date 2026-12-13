import { shipData } from '../data/source/shipData';
import { t } from '../data/source/zhHant';

export type VesselStatus = '待命' | '航行中' | '已暫停' | '已抵達' | '航線失敗';

export interface FleetVessel {
  id: string;
  modelId: string;
  name: string;
  modelName: string;
  fromPortId: string;
  toPortId: string;
  crew: number;
  cargoUnits: number;
  durability: number;
  route: { x: number; y: number }[];
  routeLength: number;
  progress: number;
  status: VesselStatus;
}

const createVessel = (
  id: string,
  modelId: string,
  fromPortId: string,
  toPortId: string,
): FleetVessel => {
  const model = shipData[modelId];
  if (!model) throw new Error(`Unknown original ship model: ${modelId}`);
  return {
    id,
    modelId,
    name: `直營船 ${id.slice(-1)}`,
    modelName: t(model.name),
    fromPortId,
    toPortId,
    crew: model.usedCrew,
    cargoUnits: 0,
    durability: model.durability,
    route: [],
    routeLength: 0,
    progress: 0,
    status: '待命',
  };
};

/** Three independently operated player ships using original port and ship records. */
export const createInitialPlayerFleet = (): FleetVessel[] => [
  createVessel('player-ship-1', '7', 'port-1', 'port-30'),
  createVessel('player-ship-2', '9', 'port-2', 'port-8'),
  createVessel('player-ship-3', '18', 'port-3', 'port-19'),
];
