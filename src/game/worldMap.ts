import { worldPorts, type WorldPort } from '../data/ports';
import { createInitialPlayerFleet, type FleetVessel } from './fleet';
import { loadOriginalWorldTilemap } from '../data/source/worldData';

const MAP_WIDTH = 2160;
const MAP_HEIGHT = 1080;
const TILE_SIZE = 32;
const PARCHMENT = { red: 226, green: 207, blue: 166 };

export interface WorldMapController {
  pause(): void;
  resume(): void;
  isPaused(): boolean;
  destroy(): void;
}

function loadImage(url: URL): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load image: ${url}`));
    image.src = url.href;
  });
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
  const colors = reducedContext.getImageData(0, 0, tileCount, 1).data;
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
    const alpha = colors[source + 3] / 255;
    const inverse = 1 - alpha;
    const red = colors[source];
    const green = colors[source + 1];
    const blue = colors[source + 2];
    const isWater = blue > green && blue > red;
    const isLand = green >= blue && green > red;
    const ink = isLand
      ? { red: 157, green: 119, blue: 69 }
      : isWater
        ? { red: 232, green: 216, blue: 181 }
        : { red: 198, green: 171, blue: 126 };
    pixels[target] = ink.red * alpha + PARCHMENT.red * inverse;
    pixels[target + 1] = ink.green * alpha + PARCHMENT.green * inverse;
    pixels[target + 2] = ink.blue * alpha + PARCHMENT.blue * inverse;
    pixels[target + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export function mountWorldMap(
  canvas: HTMLCanvasElement,
  onSelectPort: (port: WorldPort) => void,
  onClockUpdate: (dateLabel: string, paused: boolean) => void = () => undefined,
): WorldMapController {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable.');
  let width = 0;
  let height = 0;
  let ratio = 1;
  let baseMap: HTMLCanvasElement | undefined;
  let paused = false;
  let destroyed = false;
  let frameId = 0;
  let lastFrame = 0;
  let gameMinutes = 0;
  let selectedPortId = 'port-1';
  let simulationSeconds = 0;
  let lastOverlayDraw = 0;
  const playerFleet = createInitialPlayerFleet();
  const fleetPaths: Array<{ vessel: FleetVessel; from: WorldPort; to: WorldPort; control: { x: number; y: number }; phase: number }> = playerFleet.flatMap((vessel, index) => {
    const from = worldPorts.find((port) => port.id === vessel.fromPortId);
    const to = worldPorts.find((port) => port.id === vessel.toPortId);
    if (!from || !to) return [];
    const controlOffsets = [
      { x: 0, y: -72 },
      { x: 0, y: 68 },
      { x: 42, y: 0 },
    ];
    const offset = controlOffsets[index % controlOffsets.length];
    return [{ vessel, from, to, control: { x: (from.mapX + to.mapX) / 2 + offset.x, y: (from.mapY + to.mapY) / 2 + offset.y }, phase: index * 0.37 }];
  });

  const dateLabel = (): string => {
    const totalDays = Math.floor(gameMinutes / (24 * 60));
    const year = 1522 + Math.floor(totalDays / 360);
    const dayOfYear = totalDays % 360;
    const quarter = Math.floor(dayOfYear / 90) + 1;
    const day = dayOfYear % 90 + 1;
    return `${year}年 第${quarter}季 第${day}日`;
  };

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

  const drawFleet = (): void => {
    for (const [index, path] of fleetPaths.entries()) {
      const { from, to, control, phase } = path;
      context.save();
      context.beginPath();
      context.moveTo(from.mapX, from.mapY);
      context.quadraticCurveTo(control.x, control.y, to.mapX, to.mapY);
      context.setLineDash([10, 9]);
      context.strokeStyle = index === 0 ? 'rgba(255, 244, 205, .48)' : 'rgba(255, 224, 165, .32)';
      context.lineWidth = 2.5;
      context.stroke();
      context.setLineDash([]);
      const cycle = (simulationSeconds * (0.026 + index * 0.004) + phase) % 2;
      const progress = cycle <= 1 ? cycle : 2 - cycle;
      const inverse = 1 - progress;
      const x = inverse * inverse * from.mapX + 2 * inverse * progress * control.x + progress * progress * to.mapX;
      const y = inverse * inverse * from.mapY + 2 * inverse * progress * control.y + progress * progress * to.mapY;
      const dx = 2 * inverse * (control.x - from.mapX) + 2 * progress * (to.mapX - control.x);
      const dy = 2 * inverse * (control.y - from.mapY) + 2 * progress * (to.mapY - control.y);
      const direction = Math.atan2(dy, dx) + (cycle > 1 ? Math.PI : 0);
      context.translate(x, y);
      context.rotate(direction);
      context.fillStyle = 'rgba(22, 35, 38, .35)';
      context.beginPath();
      context.ellipse(-2, 5, 17, 5, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#fff0c8';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(-20, 0);
      context.lineTo(-10, 0);
      context.stroke();
      context.fillStyle = index === 0 ? '#7c3527' : index === 1 ? '#294d66' : '#8b6b2d';
      context.beginPath();
      context.moveTo(-13, -3);
      context.lineTo(13, -3);
      context.lineTo(8, 5);
      context.lineTo(-9, 5);
      context.closePath();
      context.fill();
      context.strokeStyle = '#392719';
      context.lineWidth = 1.5;
      context.stroke();
      context.strokeStyle = '#49331f';
      context.lineWidth = 1.6;
      context.beginPath();
      context.moveTo(0, -4);
      context.lineTo(0, -27);
      context.stroke();
      context.fillStyle = '#fff0cf';
      context.beginPath();
      context.moveTo(-1, -25);
      context.lineTo(-1, -6);
      context.lineTo(12, -7);
      context.closePath();
      context.fill();
      context.fillStyle = '#d5b56f';
      context.beginPath();
      context.moveTo(-2, -23);
      context.lineTo(-2, -8);
      context.lineTo(-12, -8);
      context.closePath();
      context.fill();
      context.rotate(-direction);
      context.fillStyle = '#fff4d8';
      context.font = 'bold 17px serif';
      context.fillText(`直營${index + 1}`, 12, -17);
      context.restore();
    }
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
    drawFleet();
    for (const port of worldPorts) {
      const selected = port.id === selectedPortId;
      context.beginPath();
      context.fillStyle = selected ? '#f2d44c' : '#b52d22';
      context.strokeStyle = '#3a2114';
      context.lineWidth = selected ? 3 : 1.5;
      context.arc(port.mapX, port.mapY, selected ? 7 : 4, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
    context.fillStyle = 'rgba(47, 35, 22, 0.72)';
    context.font = 'bold 20px serif';
    context.fillText('WORLD SHIPPING NETWORK', 34, 42);
    context.font = '16px serif';
    context.fillText(paused ? 'SIMULATION PAUSED' : 'SIMULATION RUNNING', 34, 68);
  };

  const publishClock = (): void => onClockUpdate(dateLabel(), paused);

  const tick = (time: number): void => {
    if (destroyed) return;
    if (!paused && lastFrame > 0) {
      const elapsed = Math.min(100, time - lastFrame);
      gameMinutes += elapsed / 1000 * 10;
      simulationSeconds += elapsed / 1000;
      publishClock();
    }
    if (time - lastOverlayDraw >= 33) {
      draw();
      lastOverlayDraw = time;
    }
    lastFrame = time;
    frameId = window.requestAnimationFrame(tick);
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

  const pause = (): void => {
    if (paused) return;
    paused = true;
    lastFrame = 0;
    publishClock();
    draw();
  };
  const resume = (): void => {
    if (!paused) return;
    paused = false;
    lastFrame = 0;
    publishClock();
    draw();
  };
  const onResize = (): void => resize();

  canvas.addEventListener('click', onClick);
  window.addEventListener('resize', onResize);
  resize();
  publishClock();
  Promise.all([
    loadOriginalWorldTilemap(),
    loadImage(new URL('../assets/source/worldTileset.png', import.meta.url)),
  ]).then(([tilemap, tileset]) => {
    baseMap = drawOriginalMap(tilemap, tileset);
    draw();
  }).catch((error: unknown) => {
    console.error(error);
  });
  frameId = window.requestAnimationFrame(tick);

  return {
    pause,
    resume,
    isPaused: () => paused,
    destroy: () => {
      destroyed = true;
      window.cancelAnimationFrame(frameId);
      canvas.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
    },
  };
}
