import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WORLD_MAP_COLUMNS } from '../src/constants';
import { calculateRegionalRouteMatrix, getRegionalPorts } from '../src/game/world/portRouteNetwork';

const rows = 1080;
const tilemapPath = resolve('src/data/assets/worldTilemap.wasm');
const tilemap = readFileSync(tilemapPath);
if (tilemap.length < WORLD_MAP_COLUMNS * rows) {
  throw new Error(`World tilemap is incomplete: ${tilemap.length} bytes`);
}

const seaCollisionAt = ({ x, y }: { x: number; y: number }): boolean => {
  if (y < 0 || y >= rows) return true;
  const wrappedX = ((x % WORLD_MAP_COLUMNS) + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS;
  return tilemap[y * WORLD_MAP_COLUMNS + wrappedX] >= 50;
};

const ports = getRegionalPorts();
const records = calculateRegionalRouteMatrix({ tilemapRows: rows, seaCollisionAt }, ports);
const reachable = records.filter((record) => record.routeFound);
const unreachable = records.filter((record) => !record.routeFound);

// Fail CI instead of silently publishing an incomplete regional economy map.
const expectedCityCount = 42;
const expectedDirectedRecords = expectedCityCount * (expectedCityCount - 1);
if (ports.length !== expectedCityCount) {
  throw new Error(`Regional port coverage changed: expected ${expectedCityCount} cities, got ${ports.length}`);
}
if (records.length !== expectedDirectedRecords) {
  throw new Error(`Regional route matrix is incomplete: expected ${expectedDirectedRecords} directed records, got ${records.length}`);
}
if (unreachable.length > 0) {
  const failedPairs = unreachable
    .slice(0, 20)
    .map((record) => `${record.fromName} -> ${record.toName}`)
    .join(', ');
  throw new Error(`Regional sea-route matrix contains ${unreachable.length} unreachable routes: ${failedPairs}`);
}
const sampleNames = new Set([
  'Lisbon|London',
  'London|Amsterdam',
  'Marseille|Genoa',
  'Venice|Athens',
  'Istanbul|Alexandria',
]);
const samples = records.filter((record) => sampleNames.has(`${record.fromName}|${record.toName}`));

const output = {
  generatedAt: new Date().toISOString(),
  source: 'original worldTilemap.wasm; land collision tile >= 50; original A* sea route finder',
  region: 'Northern Europe through Iberia and the Mediterranean, including North Africa and Ottoman markets',
  cityCount: ports.length,
  uniqueCityPairs: ports.length * (ports.length - 1) / 2,
  directedRecords: records.length,
  reachableDirectedRecords: reachable.length,
  unreachableDirectedRecords: unreachable.length,
  ports,
  routes: records,
};

mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/regional-sea-route-matrix.json', JSON.stringify(output, null, 2));

// The game imports this compact, generated lookup table. A* is used only here,
// once during data generation, never during quarterly economic calculations.
const runtimeDistances = records.map(({ fromPortId, toPortId, seaDistance }) => ({
  fromPortId,
  toPortId,
  seaDistance: seaDistance as number,
}));
writeFileSync(
  'src/data/regionalSeaRouteDistances.generated.ts',
  `// Generated from the original world map. Do not edit by hand.\nexport const regionalSeaRouteDistances: ReadonlyArray<{ fromPortId: string; toPortId: string; seaDistance: number }> = ${JSON.stringify(runtimeDistances)};\n`,
);
console.log(JSON.stringify({
  cityCount: output.cityCount,
  uniqueCityPairs: output.uniqueCityPairs,
  directedRecords: output.directedRecords,
  reachableDirectedRecords: output.reachableDirectedRecords,
  unreachableDirectedRecords: output.unreachableDirectedRecords,
  runtimeModule: 'src/data/regionalSeaRouteDistances.generated.ts',
  samples,
}, null, 2));
