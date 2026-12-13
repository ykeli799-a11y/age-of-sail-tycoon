import { regularPorts } from './portData';
import { regions, markets } from './portExtraData';
import { t } from './zhHant';

export const originalWorldPorts = regularPorts.map((port, index) => ({
  id: `port-${index + 1}`,
  name: port.name,
  displayName: t(port.name),
  mapX: port.position.x,
  mapY: port.position.y,
  economy: port.economy,
  industry: port.industry,
  allegiance: [...port.allegiances],
  regionId: port.regionId,
  regionName: t(regions[port.regionId]),
  marketId: port.marketId,
  marketName: t(markets[port.marketId]),
  industryId: port.industryId,
  tileset: port.tileset,
}));

const WORLD_MAP_COLUMNS = 2160;
const SEA_AREA_COLUMNS = 30;

export const toWorldMapPixel = (mapX: number, mapY: number, width: number, height: number) => ({
  x: ((mapX % WORLD_MAP_COLUMNS) + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS / WORLD_MAP_COLUMNS * width,
  y: mapY / 1080 * height,
});

export const loadOriginalWorldTilemap = async (): Promise<Uint8Array> => {
  const url = new URL('./worldTilemap.wasm', import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load original world tilemap: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

export const loadOriginalWindCurrent = async (): Promise<Uint8Array> => {
  const url = new URL('./windsCurrent.wasm', import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load original wind/current data: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

export const getOriginalWindAndCurrent = (
  data: Uint8Array,
  mapX: number,
  mapY: number,
  isSummer: boolean,
) => {
  const seaArea = Math.floor(mapX / 72) + Math.floor(mapY / 72) * SEA_AREA_COLUMNS;
  const wind = {
    direction: data[isSummer ? seaArea : seaArea + 900],
    speed: data[isSummer ? seaArea + 450 : seaArea + 1350],
  };
  const current = {
    direction: data[seaArea + 1800],
    speed: data[seaArea + 2250],
  };
  return { seaArea, wind, current };
};
