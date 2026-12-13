import {
  RegularPort,
  SupplyPortBase,
  BuildingLocations,
  regularPorts,
  supplyPorts,
  SUPPLY_PORT_BUILDINGS,
  SUPPLY_PORT_TILESET,
} from '../../data/portData';
import { Position } from '../../types';
import { markets } from '../../data/portExtraData';

export type PortData = (
  | (RegularPort & { isSupplyPort: false })
  | (SupplyPortBase & {
      buildings: BuildingLocations;
      tileset: 3;
      isSupplyPort: true;
    })
) & { id: string; tilemap: number };

export const getPortData = (id: string): PortData => {
  const number = Number(id) - 1;

  if (number >= regularPorts.length + supplyPorts.length) {
    throw Error('Port does not exist!');
  }

  const isSupplyPort = number >= regularPorts.length;

  if (!isSupplyPort) {
    return {
      ...regularPorts[number],
      id,
      isSupplyPort,
      tilemap: number,
    };
  }

  return {
    ...supplyPorts[number - regularPorts.length],
    buildings: SUPPLY_PORT_BUILDINGS,
    tileset: SUPPLY_PORT_TILESET,
    id,
    isSupplyPort,
    tilemap: regularPorts.length,
  };
};

let portCoordinates: Position[];

const getPortCoordinates = () => {
  if (!portCoordinates) {
    portCoordinates = regularPorts
      .map(({ position }) => position)
      .concat(supplyPorts.map(({ position }) => position));
  }
  return portCoordinates;
};

export const isAdjacentToPort = ({ x, y }: Position, portId: string) => {
  const portCoordinate = getPortCoordinates()[Number(portId) - 1];
  if (!portCoordinate) return false;

  const deltaX = Math.abs(portCoordinate.x - x);
  const deltaY = Math.abs(portCoordinate.y - y);
  return deltaX <= 2 && deltaY <= 2 && deltaX + deltaY <= 3;
};

export const portAdjacentAt = (position: Position) => {
  const i = getPortCoordinates().findIndex((portCoordinate) =>
    isAdjacentToPort(position, String(getPortCoordinates().indexOf(portCoordinate) + 1)),
  );

  return i === -1 ? null : String(i + 1);
};

export const getRegionOrIfSupplyPort = (portId: string) => {
  const port = getPortData(portId);

  if (!port.isSupplyPort) {
    const { marketId } = port;
    return markets[marketId];
  }

  return 'Supply port';
};
