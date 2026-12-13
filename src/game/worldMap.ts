import { worldPorts, type WorldPort } from '../data/ports';
import { getOriginalWindAndCurrent, loadOriginalWindCurrent, loadOriginalWorldTilemap } from '../data/source/worldData';
import { getSailingSpeedFactor, type SeaCondition } from './voyagePhysics';
import { findSeaRoute, getPositionAlongSeaRoute, getSeaRouteHeading, getSeaRouteLength } from './seaRoute';

const MAP_WIDTH = 2160;
const MAP_HEIGHT = 1080;
const TILE_SIZE = 32;
const ORIGIN_ID = 'port-1';
const DESTINATION_ID = 'port-30';
const PARCHMENT = { red: 226, green: 207, blue: 166 };

type Point = { x: number; y: number };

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
  destroy(): void;
}

export function mountWorldMap(
  canvas: HTMLCanvasElement,
  onSelectPort: (port: WorldPort) => void,
): WorldMapController {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable.');

  let width = 0;
  let height = 0;
  let ratio = 1;
  let baseMap: HTMLCanvasElement | undefined;
  let shipSprites: HTMLImageElement | undefined;
  let seaRoute: Point[] = [];
  let seaRouteLength = 0;
  let windData: Uint8Array | undefined;
  let currentWind: { wind: SeaCondition; current: SeaCondition } | undefined;
  const demoShip = { id: '7', crew: 30, cargoUnits: 0, durability: 30 };
  let voyageProgress = 0;
  let running = false;
  let animationFrame = 0;
  let lastFrame = 0;
  let selectedPortId = ORIGIN_ID;
  const origin = worldPorts.find((port) => port.id === ORIGIN_ID) ?? worldPorts[0];
  const destination = worldPorts.find((port) => port.id === DESTINATION_ID) ?? worldPorts[1];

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

    const from = portPoint(origin);
    const to = portPoint(destination);
    const route = seaRoute.length > 1 ? seaRoute : [from, to];
    context.save();
    context.setLineDash([12, 9]);
    context.strokeStyle = 'rgba(116, 63, 34, 0.9)';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(route[0].x, route[0].y);
    for (let index = 1; index < route.length; index += 1) {
      context.lineTo(route[index].x, route[index].y);
    }
    context.stroke();
    context.restore();

    const shipPosition = seaRoute.length > 1
      ? getPositionAlongSeaRoute(seaRoute, voyageProgress)
      : from;
    const heading = seaRoute.length > 1
      ? getSeaRouteHeading(seaRoute, voyageProgress * seaRouteLength)
      : 2;
    if (windData) {
      const conditions = getOriginalWindAndCurrent(windData, shipPosition.x, shipPosition.y, true);
      currentWind = { wind: conditions.wind, current: conditions.current };
    }
    const frameOffsets = [0, 2, 2, 2, 4, 6, 6, 6];
    const frame = 8 + frameOffsets[heading];
    if (shipSprites && shipSprites.width >= (frame + 1) * 64) {
      context.drawImage(shipSprites, frame * 64, 0, 64, 64, shipPosition.x - 20, shipPosition.y - 20, 40, 40);
    } else {
      drawShipFallback(context, shipPosition, Math.atan2(to.y - from.y, to.x - from.x));
    }
    if (currentWind) {
      context.fillStyle = 'rgba(35, 27, 17, 0.88)';
      context.fillRect(shipPosition.x + 24, shipPosition.y - 28, 190, 30);
      context.fillStyle = '#fff2c2';
      context.font = 'bold 15px sans-serif';
      context.fillText(`風力 ${currentWind.wind.speed} · 洋流 ${currentWind.current.speed}`, shipPosition.x + 32, shipPosition.y - 8);
    }

    context.fillStyle = '#3b2417';
    context.font = 'bold 20px sans-serif';
    context.fillText(origin.displayName, from.x + 12, from.y - 12);
    context.fillText(destination.displayName, to.x + 12, to.y - 12);
  };

  const tick = (time: number): void => {
    if (!running) return;
    if (lastFrame && seaRoute.length > 1 && windData) {
      const elapsed = Math.min(100, time - lastFrame);
      const position = getPositionAlongSeaRoute(seaRoute, voyageProgress);
      const heading = getSeaRouteHeading(seaRoute, voyageProgress * seaRouteLength);
      const conditions = getOriginalWindAndCurrent(windData, position.x, position.y, true);
      currentWind = { wind: conditions.wind, current: conditions.current };
      const speedFactor = getSailingSpeedFactor(demoShip, conditions.wind, conditions.current, heading);
      voyageProgress = Math.min(1, voyageProgress + (elapsed * speedFactor) / (seaRouteLength * 280));
    }
    lastFrame = time;
    if (voyageProgress >= 1) running = false;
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
  ]).then(([tilemap, wind, tileset, ships]) => {
    baseMap = drawOriginalMap(tilemap, tileset);
    windData = wind;
    shipSprites = ships;
    const from = portPoint(origin);
    const to = portPoint(destination);
    seaRoute = findSeaRoute(from, to, MAP_HEIGHT, (position) => {
      if (position.y < 0 || position.y >= MAP_HEIGHT) return true;
      const x = ((position.x % MAP_WIDTH) + MAP_WIDTH) % MAP_WIDTH;
      return tilemap[position.y * MAP_WIDTH + x] >= 50;
    }) ?? [];
    seaRouteLength = seaRoute.length > 1 ? getSeaRouteLength(seaRoute) : 0;
    draw();
  }).catch((error: unknown) => {
    console.error(error);
    draw();
  });

  return {
    startVoyage: () => {
      if (running) return;
      if (voyageProgress >= 1) voyageProgress = 0;
      running = true;
      lastFrame = 0;
      animationFrame = window.requestAnimationFrame(tick);
    },
    pauseVoyage: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      lastFrame = 0;
    },
    replayVoyage: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      voyageProgress = 0;
      lastFrame = 0;
      draw();
    },
    destroy: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      canvas.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
    },
  };
}
