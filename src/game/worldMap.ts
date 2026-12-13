import { worldPorts, type WorldPort } from '../data/ports';
import { getOriginalWindAndCurrent, loadOriginalWindCurrent, loadOriginalWorldTilemap } from '../data/source/worldData';
import { getSailingSpeedFactor, type SeaCondition } from './voyagePhysics';
import { findSeaRoute, getPositionAlongSeaRoute, getSeaRouteHeading, getSeaRouteLength } from './seaRoute';
import { createInitialPlayerFleet, type FleetVessel, type VesselStatus } from './fleet';

const MAP_WIDTH = 2160;
const MAP_HEIGHT = 1080;
const TILE_SIZE = 32;
const PARCHMENT = { red: 226, green: 207, blue: 166 };
const ROUTE_COLORS = ['#8f3826', '#315b73', '#4f7041'];

type Point = { x: number; y: number };
export interface FleetStatusRow {
  id: string;
  name: string;
  modelName: string;
  routeLabel: string;
  status: VesselStatus;
  capacity: number;
  crew: number;
  progress: number;
}

function loadImage(url: URL): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load image: ${url}`));
    image.src = url.href;
  });
}

function portPoint(port: WorldPort): Point {
  return { x: port.mapX, y: port.mapY };
}

function drawOriginalMap(tilemap: Uint8Array, tileset: HTMLImageElement): HTMLCanvasElement {
  const tileCount = Math.floor(tileset.width / TILE_SIZE);
  const reduced = document.createElement('canvas');
  reduced.width = tileCount;
  reduced.height = 1;
  const reducedContext = reduced.getContext('2d', { willReadFrequently: true });
  if (!reducedContext) throw new Error('Unable to create tileset sampler.');
  reducedContext.imageSmoothingEnabled = true;
  reducedContext.imageSmoothingQuality = 'high';
  for (let tile = 0; tile < tileCount; tile += 1) {
    reducedContext.drawImage(tileset, tile * TILE_SIZE, 0, TILE_SIZE, TILE_SIZE, tile, 0, 1, 1);
  }
  const reducedPixels = reducedContext.getImageData(0, 0, tileCount, 1).data;
  const canvas = document.createElement('canvas');
  canvas.width = MAP_WIDTH;
  canvas.height = MAP_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create original map canvas.');
  const image = context.createImageData(MAP_WIDTH, MAP_HEIGHT);
  const pixels = image.data;
  const count = Math.min(tilemap.length, MAP_WIDTH * MAP_HEIGHT);
  for (let index = 0; index < count; index += 1) {
    const tile = tilemap[index] < tileCount ? tilemap[index] : 0;
    const source = tile * 4;
    const target = index * 4;
    const alpha = reducedPixels[source + 3] / 255;
    const inverseAlpha = 1 - alpha;
    const red = reducedPixels[source];
    const green = reducedPixels[source + 1];
    const blue = reducedPixels[source + 2];
    const isWater = blue > green && blue > red;
    const isLand = green >= blue && green > red;
    const ink = isLand
      ? { red: 157, green: 119, blue: 69 }
      : isWater
        ? { red: 232, green: 216, blue: 181 }
        : { red: 198, green: 171, blue: 126 };
    pixels[target] = ink.red * alpha + PARCHMENT.red * inverseAlpha;
    pixels[target + 1] = ink.green * alpha + PARCHMENT.green * inverseAlpha;
    pixels[target + 2] = ink.blue * alpha + PARCHMENT.blue * inverseAlpha;
    pixels[target + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function drawShipFallback(context: CanvasRenderingContext2D, point: Point, angle: number): void {
  context.save();
  context.translate(point.x, point.y);
  context.rotate(angle);
  context.fillStyle = '#633b22';
  context.strokeStyle = '#f8e8c5';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(16, 0);
  context.lineTo(-11, -8);
  context.lineTo(-7, 0);
  context.lineTo(-11, 8);
  context.closePath();
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(-1, -1);
  context.lineTo(-1, -18);
  context.lineTo(9, -5);
  context.stroke();
  context.restore();
}

export interface WorldMapController {
  startVoyage(): void;
  pauseVoyage(): void;
  replayVoyage(): void;
  getFleetStatus(): FleetStatusRow[];
  destroy(): void;
}

export function mountWorldMap(
  canvas: HTMLCanvasElement,
  onSelectPort: (port: WorldPort) => void,
  onFleetUpdate: (fleet: FleetStatusRow[]) => void = () => undefined,
): WorldMapController {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable.');
  let width = 0;
  let height = 0;
  let ratio = 1;
  let baseMap: HTMLCanvasElement | undefined;
  let shipSprites: HTMLImageElement | undefined;
  let windData: Uint8Array | undefined;
  let running = false;
  let animationFrame = 0;
  let lastFrame = 0;
  let lastStatusUpdate = 0;
  let selectedPortId = 'port-1';
  const fleet: FleetVessel[] = createInitialPlayerFleet();
  const portsById = new Map(worldPorts.map((port) => [port.id, port]));

  const getFleetStatus = (): FleetStatusRow[] => fleet.map((vessel) => {
    const from = portsById.get(vessel.fromPortId);
    const to = portsById.get(vessel.toPortId);
    return {
      id: vessel.id,
      name: vessel.name,
      modelName: vessel.modelName,
      routeLabel: `${from?.displayName ?? vessel.fromPortId} → ${to?.displayName ?? vessel.toPortId}`,
      status: vessel.status,
      capacity: Number(vessel.id === 'player-ship-1' ? 120 : vessel.id === 'player-ship-2' ? 450 : 500),
      crew: vessel.crew,
      progress: Math.round(vessel.progress * 100),
    };
  });

  const notifyFleet = (): void => onFleetUpdate(getFleetStatus());

  const resize = (): void => {
    const rect = canvas.getBoundingClientRect();
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    context.setTransform(ratio * width / MAP_WIDTH, 0, 0, ratio * height / MAP_HEIGHT, 0, 0);
    draw();
  };

  const draw = (): void => {
    context.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
    if (baseMap) context.drawImage(baseMap, 0, 0);
    else {
      context.fillStyle = '#e2cfa6';
      context.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      context.fillStyle = '#6b4b2b';
      context.font = '32px serif';
      context.fillText('正在載入原版世界地圖…', 60, 90);
    }

    context.save();
    context.strokeStyle = 'rgba(91, 65, 37, 0.22)';
    context.lineWidth = 1;
    for (let x = 0; x <= MAP_WIDTH; x += 180) {
      context.beginPath(); context.moveTo(x, 0); context.lineTo(x, MAP_HEIGHT); context.stroke();
    }
    for (let y = 0; y <= MAP_HEIGHT; y += 180) {
      context.beginPath(); context.moveTo(0, y); context.lineTo(MAP_WIDTH, y); context.stroke();
    }
    context.restore();

    worldPorts.forEach((port) => {
      const point = portPoint(port);
      const selected = port.id === selectedPortId;
      context.beginPath();
      context.fillStyle = selected ? '#f2d44c' : '#b52d22';
      context.strokeStyle = '#3a2114';
      context.lineWidth = selected ? 3 : 1.5;
      context.arc(point.x, point.y, selected ? 7 : 4, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    });

    fleet.forEach((vessel, index) => {
      if (vessel.route.length < 2) return;
      const color = ROUTE_COLORS[index % ROUTE_COLORS.length];
      context.save();
      context.setLineDash([9, 8]);
      context.strokeStyle = color;
      context.globalAlpha = 0.72;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(vessel.route[0].x, vessel.route[0].y);
      for (let point = 1; point < vessel.route.length; point += 1) {
        context.lineTo(vessel.route[point].x, vessel.route[point].y);
      }
      context.stroke();
      context.restore();

      const position = getPositionAlongSeaRoute(vessel.route, vessel.progress);
      const heading = getSeaRouteHeading(vessel.route, vessel.progress * vessel.routeLength);
      const frameOffsets = [0, 2, 2, 2, 4, 6, 6, 6];
      const frame = 8 + frameOffsets[heading];
      if (shipSprites && shipSprites.width >= (frame + 1) * 32) {
        context.drawImage(shipSprites, frame * 32, 0, 32, 32, position.x - 19, position.y - 19, 38, 38);
      } else {
        const next = vessel.route[Math.min(vessel.route.length - 1, 1)];
        drawShipFallback(context, position, Math.atan2(next.y - position.y, next.x - position.x));
      }
      context.fillStyle = color;
      context.font = 'bold 16px sans-serif';
      context.fillText(vessel.name, position.x + 17, position.y + 20);
    });

    const selected = fleet[0];
    if (selected && selected.route.length > 1 && windData) {
      const position = getPositionAlongSeaRoute(selected.route, selected.progress);
      const conditions = getOriginalWindAndCurrent(windData, position.x, position.y, true);
      context.fillStyle = 'rgba(35, 27, 17, 0.88)';
      context.fillRect(position.x + 24, position.y - 28, 190, 30);
      context.fillStyle = '#fff2c2';
      context.font = 'bold 15px sans-serif';
      context.fillText(`風力 ${conditions.wind.speed} · 洋流 ${conditions.current.speed}`, position.x + 32, position.y - 8);
    }
  };

  const tick = (time: number): void => {
    if (!running) return;
    if (lastFrame) {
      const elapsed = Math.min(100, time - lastFrame);
      for (const vessel of fleet) {
        if (vessel.status !== '航行中' || vessel.route.length < 2 || !windData) continue;
        const position = getPositionAlongSeaRoute(vessel.route, vessel.progress);
        const heading = getSeaRouteHeading(vessel.route, vessel.progress * vessel.routeLength);
        const conditions = getOriginalWindAndCurrent(windData, position.x, position.y, true);
        const speedFactor = getSailingSpeedFactor(
          { id: vessel.modelId, crew: vessel.crew, cargoUnits: vessel.cargoUnits, durability: vessel.durability },
          conditions.wind,
          conditions.current,
          heading,
        );
        vessel.progress = Math.min(1, vessel.progress + (elapsed * speedFactor) / (vessel.routeLength * 280));
        if (vessel.progress >= 1) vessel.status = '已抵達';
      }
    }
    lastFrame = time;
    if (time - lastStatusUpdate > 500) {
      notifyFleet();
      lastStatusUpdate = time;
    }
    if (fleet.every((vessel) => vessel.status !== '航行中')) {
      running = false;
      notifyFleet();
    }
    draw();
    if (running) animationFrame = window.requestAnimationFrame(tick);
  };

  const onClick = (event: MouseEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * MAP_WIDTH;
    const y = (event.clientY - rect.top) / rect.height * MAP_HEIGHT;
    let nearest: WorldPort | undefined;
    let nearestDistance = 18 * 18;
    for (const port of worldPorts) {
      const dx = port.mapX - x;
      const dy = port.mapY - y;
      const distance = dx * dx + dy * dy;
      if (distance < nearestDistance) {
        nearest = port;
        nearestDistance = distance;
      }
    }
    if (nearest) {
      selectedPortId = nearest.id;
      onSelectPort(nearest);
      draw();
    }
  };

  const onResize = (): void => resize();
  canvas.addEventListener('click', onClick);
  window.addEventListener('resize', onResize);
  resize();

  Promise.all([
    loadOriginalWorldTilemap(),
    loadOriginalWindCurrent(),
    loadImage(new URL('../assets/source/worldTileset.png', import.meta.url)),
    loadImage(new URL('../assets/source/worldShips.png', import.meta.url)),
  ]).then(async ([tilemap, wind, tileset, ships]) => {
    baseMap = drawOriginalMap(tilemap, tileset);
    windData = wind;
    shipSprites = ships;
    const collisionAt = (position: Point): boolean => {
      if (position.y < 0 || position.y >= MAP_HEIGHT) return true;
      const x = ((position.x % MAP_WIDTH) + MAP_WIDTH) % MAP_WIDTH;
      return tilemap[position.y * MAP_WIDTH + x] >= 50;
    };
    for (const vessel of fleet) {
      const from = portsById.get(vessel.fromPortId);
      const to = portsById.get(vessel.toPortId);
      if (!from || !to) {
        vessel.status = '航線失敗';
        continue;
      }
      const route = findSeaRoute(portPoint(from), portPoint(to), MAP_HEIGHT, collisionAt);
      if (!route || route.length < 2) {
        vessel.status = '航線失敗';
        continue;
      }
      vessel.route = route;
      vessel.routeLength = getSeaRouteLength(route);
      vessel.status = '待命';
    }
    notifyFleet();
    draw();
  }).catch((error: unknown) => {
    console.error(error);
    for (const vessel of fleet) vessel.status = '航線失敗';
    notifyFleet();
    draw();
  });

  return {
    startVoyage: () => {
      for (const vessel of fleet) {
        if (vessel.status === '待命' || vessel.status === '已暫停') {
          if (vessel.route.length > 1) vessel.status = '航行中';
        }
      }
      if (!fleet.some((vessel) => vessel.status === '航行中')) return;
      running = true;
      lastFrame = 0;
      notifyFleet();
      animationFrame = window.requestAnimationFrame(tick);
    },
    pauseVoyage: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      lastFrame = 0;
      for (const vessel of fleet) {
        if (vessel.status === '航行中') vessel.status = '已暫停';
      }
      notifyFleet();
    },
    replayVoyage: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      for (const vessel of fleet) {
        vessel.progress = 0;
        vessel.status = vessel.route.length > 1 ? '待命' : '航線失敗';
      }
      lastFrame = 0;
      notifyFleet();
      draw();
    },
    getFleetStatus,
    destroy: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      canvas.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
    },
  };
}
