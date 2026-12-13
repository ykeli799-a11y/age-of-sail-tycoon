import { worldPorts, type WorldPort } from '../data/ports';
import { loadOriginalWorldTilemap } from '../data/source/worldData';

const MAP_WIDTH = 2160;
const MAP_HEIGHT = 1080;
const TILE_SIZE = 32;
const PARCHMENT = { red: 226, green: 207, blue: 166 };
type Point = { x: number; y: number };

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
      publishClock();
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
      pause();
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
