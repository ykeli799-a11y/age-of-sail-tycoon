export type PortId = string;
export type ShipId = string;
export type CompanyId = string;

export interface Port {
  id: PortId;
  name: string;
  regionId: string;
  longitude: number;
  latitude: number;
  population: number;
  tourism: number;
  industry: number;
}

export interface Ship {
  id: ShipId;
  name: string;
  companyId: CompanyId;
  capacity: number;
  speed: number;
  durability: number;
  armament: number;
  passengers: number;
  cargo: number;
  position: { x: number; y: number };
  route: PortId[];
  routeProgress: number;
}

export interface MerchantCompany {
  id: CompanyId;
  name: string;
  isPlayer: boolean;
  cash: number;
  ships: ShipId[];
  quarterlyRevenue: number;
  quarterlyCosts: number;
}

export interface WorldState {
  quarter: number;
  ports: Record<PortId, Port>;
  ships: Record<ShipId, Ship>;
  companies: Record<CompanyId, MerchantCompany>;
}
