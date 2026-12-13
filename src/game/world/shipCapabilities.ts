import { shipData } from '../../data/shipData';

export type ShipRole = 'coastal' | 'merchant' | 'warship' | 'explorer';

export interface ShipCapabilities {
  role: ShipRole;
  roleLabel: string;
  rangeLabel: string;
  maximumRouteLength: number;
  cargoCapacity: number;
  maximumGuns: number;
  durability: number;
}

const COASTAL_SHIPS = new Set(['1', '2', '4', '5', '19', '25']);
const REGIONAL_SHIPS = new Set(['3', '6', '8', '13', '14', '22']);
const WARSHIPS = new Set(['11', '15', '16', '17', '21', '23', '24']);
const MERCHANT_SHIPS = new Set(['9', '10', '18', '20']);

export const getShipCapabilities = (shipId: string): ShipCapabilities => {
  const design = shipData[shipId];
  if (!design) {
    return {
      role: 'explorer',
      roleLabel: '一般航行船',
      rangeLabel: '未知',
      maximumRouteLength: 0,
      cargoCapacity: 0,
      maximumGuns: 0,
      durability: 0,
    };
  }

  const role: ShipRole = COASTAL_SHIPS.has(shipId)
    ? 'coastal'
    : WARSHIPS.has(shipId)
      ? 'warship'
      : MERCHANT_SHIPS.has(shipId)
        ? 'merchant'
        : 'explorer';

  const maximumRouteLength = COASTAL_SHIPS.has(shipId)
    ? 320
    : REGIONAL_SHIPS.has(shipId)
      ? 900
      : 2200;

  const roleLabels: Record<ShipRole, string> = {
    coastal: '近海小船',
    merchant: '大型商船',
    warship: '戰鬥船',
    explorer: '探索船',
  };

  return {
    role,
    roleLabel: roleLabels[role],
    rangeLabel: COASTAL_SHIPS.has(shipId)
      ? '近海'
      : REGIONAL_SHIPS.has(shipId)
        ? '區域航行'
        : '遠洋',
    maximumRouteLength,
    cargoCapacity: design.capacity,
    maximumGuns: design.maximumGuns,
    durability: design.durability,
  };
};

export const canShipSailRoute = (shipId: string, routeLength: number) =>
  Number.isFinite(routeLength) &&
  routeLength > 0 &&
  routeLength <= getShipCapabilities(shipId).maximumRouteLength;
