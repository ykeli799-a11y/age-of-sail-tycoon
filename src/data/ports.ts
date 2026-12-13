import { originalWorldPorts } from './source/worldData';

export interface WorldPort {
  id: string;
  name: string;
  displayName: string;
  mapX: number;
  mapY: number;
  economy: number;
  industry: number;
  allegiance: number[];
  regionId: string;
  regionName: string;
  marketId: string;
  marketName: string;
  industryId: string;
  tileset: number;
}

/** The playable port list is sourced directly from the original 130-port dataset. */
export const worldPorts: WorldPort[] = originalWorldPorts;
