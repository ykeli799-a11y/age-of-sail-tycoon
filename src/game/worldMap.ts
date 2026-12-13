import { worldPorts, type WorldPort } from '../data/ports';

const MAP_WIDTH = 1200;
const MAP_HEIGHT = 600;
const ORIGIN_ID = 'lisbon';
const DESTINATION_ID = 'london';

type Point = { x: number; y: number };

const landShapes: Point[][] = [
  [{x:75,y:115},{x:115,y:75},{x:195,y:58},{x:255,y:82},{x:290,y:125},{x:270,y:165},{x:225,y:180},{x:205,y:225},{x:165,y:245},{x:145,y:210},{x:105,y:195},{x:85,y:155}],
  [{x:240,y:255},{x:280,y:275},{x:305,y:330},{x:295,y:390},{x:275,y:450},{x:245,y:505},{x:220,y:465},{x:225,y:405},{x:205,y:350},{x:215,y:295}],
  [{x:510,y:105},{x:560,y:78},{x:635,y:85},{x:685,y:112},{x:745,y:100},{x:800,y:128},{x:845,y:160},{x:825,y:190},{x:780,y:188},{x:760,y:220},{x:720,y:215},{x:700,y:250},{x:660,y:240},{x:635,y:205},{x:600,y:210},{x:570,y:180},{x:530,y:175}],
  [{x:600,y:230},{x:660,y:245},{x:690,y:290},{x:680,y:360},{x:650,y:430},{x:620,y:485},{x:590,y:450},{x:575,y:385},{x:580,y:320},{x:560,y:275}],
  [{x:780,y:115},{x:850,y:90},{x:930,y:100},{x:1000,y:130},{x:1060,y:175},{x:1090,y:220},{x:1060,y:255},{x:1015,y:235},{x:980,y:270},{x:935,y:245},{x:900,y:210},{x:855,y:205},{x:820,y:165}],
  [{x:930,y:290},{x:980,y:270},{x:1025,y:300},{x:1040,y:355},{x:1015,y:400},{x:975,y:430},{x:945,y:390},{x:925,y:340}],
  [{x:1050,y:445},{x:1100,y:430},{x:1135,y:455},{x:1115,y:485},{x:1070,y:480}],
];

function project(longitude: number, latitude: number): Point {
  return {
    x: ((longitude + 180) / 360) * MAP_WIDTH,
    y: ((85 - latitude) / 170) * MAP_HEIGHT,
  };
}

function drawLand(ctx: CanvasRenderingContext2D): void {
  for (const shape of landShapes) {
    ctx.beginPath();
    shape.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#b89b68';
    ctx.strokeStyle = '#e1c894';
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#705d3e';
    ctx.lineWidth = 1;
    for (let y = 100; y < MAP_HEIGHT; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(MAP_WIDTH, y - 24);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawShip(ctx: CanvasRenderingContext2D, point: Point, angle: number): void {
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(angle);
  ctx.fillStyle = '#5a2d1d';
  ctx.strokeStyle = '#f6e5bd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.lineTo(-11, -8);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-11, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#f8e8c5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.lineTo(-2, -17);
  ctx.lineTo(8, -4);
  ctx.stroke();
  ctx.restore();
}

const GRID_SIZE = 10;
const GRID_COLUMNS = MAP_WIDTH / GRID_SIZE;
const GRID_ROWS = MAP_HEIGHT / GRID_SIZE;
const GRID_COUNT = GRID_COLUMNS * GRID_ROWS;

function isLand(point: Point): boolean {
  return landShapes.some((polygon) => {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const a = polygon[i];
      const b = polygon[j];
      const crosses = (a.y > point.y) !== (b.y > point.y);
      const boundaryX = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y || 1) + a.x;
      if (crosses && point.x < boundaryX) inside = !inside;
    }
    return inside;
  });
}

function nearestSeaPoint(position: Point): Point | undefined {
  const centerX = Math.max(0, Math.min(GRID_COLUMNS - 1, Math.floor(position.x / GRID_SIZE)));
  const centerY = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(position.y / GRID_SIZE)));
  for (let radius = 0; radius <= 18; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const x = centerX + dx;
        const y = centerY + dy;
        if (x < 0 || x >= GRID_COLUMNS || y < 0 || y >= GRID_ROWS) continue;
        const point = { x: x * GRID_SIZE + GRID_SIZE / 2, y: y * GRID_SIZE + GRID_SIZE / 2 };
        if (!isLand(point)) return point;
      }
    }
  }
  return undefined;
}

interface QueueNode {
  index: number;
  score: number;
}

function heapPush(heap: QueueNode[], node: QueueNode): void {
  heap.push(node);
  let index = heap.length - 1;
  while (index > 0) {
    const parent = Math.floor((index - 1) / 2);
    if (heap[parent].score <= node.score) break;
    heap[index] = heap[parent];
    index = parent;
  }
  heap[index] = node;
}

function heapPop(heap: QueueNode[]): QueueNode | undefined {
  if (heap.length === 0) return undefined;
  const first = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= heap.length) break;
      const child = right < heap.length && heap[right].score < heap[left].score ? right : left;
      if (heap[child].score >= last.score) break;
      heap[index] = heap[child];
      index = child;
    }
    heap[index] = last;
  }
  return first;
}

function findSeaRoute(start: Point, end: Point): Point[] {
  const from = nearestSeaPoint(start);
  const to = nearestSeaPoint(end);
  if (!from || !to) return [start, end];

  const startIndex = Math.floor(from.y / GRID_SIZE) * GRID_COLUMNS + Math.floor(from.x / GRID_SIZE);
  const endIndex = Math.floor(to.y / GRID_SIZE) * GRID_COLUMNS + Math.floor(to.x / GRID_SIZE);
  const costs = new Float64Array(GRID_COUNT);
  costs.fill(Number.POSITIVE_INFINITY);
  const parents = new Int32Array(GRID_COUNT);
  parents.fill(-1);
  const closed = new Uint8Array(GRID_COUNT);
  const heap: QueueNode[] = [];
  const heuristic = (x: number, y: number): number => {
    const dx = Math.abs(Math.floor(to.x / GRID_SIZE) - x);
    const dy = Math.abs(Math.floor(to.y / GRID_SIZE) - y);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };

  costs[startIndex] = 0;
  heapPush(heap, { index: startIndex, score: heuristic(Math.floor(from.x / GRID_SIZE), Math.floor(from.y / GRID_SIZE)) });
  const directions = [
    [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2],
  ];
  let visited = 0;

  while (heap.length > 0 && visited < GRID_COUNT) {
    const current = heapPop(heap)!;
    if (closed[current.index]) continue;
    closed[current.index] = 1;
    visited += 1;
    if (current.index === endIndex) {
      const path: Point[] = [];
      let index = endIndex;
      while (index !== -1) {
        const x = index % GRID_COLUMNS;
        const y = Math.floor(index / GRID_COLUMNS);
        path.push({ x: x * GRID_SIZE + GRID_SIZE / 2, y: y * GRID_SIZE + GRID_SIZE / 2 });
        if (index === startIndex) break;
        index = parents[index];
      }
      if (path[path.length - 1].x !== from.x || path[path.length - 1].y !== from.y) return [start, end];
      path.reverse();
      return [start, ...path, end];
    }

    const x = current.index % GRID_COLUMNS;
    const y = Math.floor(current.index / GRID_COLUMNS);
    for (const [dx, dy, stepCost] of directions) {
      const nextX = x + dx;
      const nextY = y + dy;
      if (nextX < 0 || nextX >= GRID_COLUMNS || nextY < 0 || nextY >= GRID_ROWS) continue;
      const nextPoint = { x: nextX * GRID_SIZE + GRID_SIZE / 2, y: nextY * GRID_SIZE + GRID_SIZE / 2 };
      const nextIndex = nextY * GRID_COLUMNS + nextX;
      if (closed[nextIndex] || isLand(nextPoint)) continue;
      if (dx !== 0 && dy !== 0) {
        const sideA = { x: (x + dx) * GRID_SIZE + GRID_SIZE / 2, y: y * GRID_SIZE + GRID_SIZE / 2 };
        const sideB = { x: x * GRID_SIZE + GRID_SIZE / 2, y: (y + dy) * GRID_SIZE + GRID_SIZE / 2 };
        if (isLand(sideA) || isLand(sideB)) continue;
      }
      const nextCost = costs[current.index] + stepCost;
      if (nextCost >= costs[nextIndex]) continue;
      costs[nextIndex] = nextCost;
      parents[nextIndex] = current.index;
      heapPush(heap, { index: nextIndex, score: nextCost + heuristic(nextX, nextY) });
    }
  }
  return [start, end];
}

function measureRoute(route: Point[]): number[] {
  const lengths: number[] = [];
  for (let index = 1; index < route.length; index += 1) {
    lengths.push(Math.hypot(route[index].x - route[index - 1].x, route[index].y - route[index - 1].y));
  }
  return lengths;
}

function pointAlongRoute(route: Point[], lengths: number[], progress: number): Point {
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let remaining = Math.max(0, Math.min(1, progress)) * total;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index];
    if (remaining <= length || index === lengths.length - 1) {
      const ratio = length === 0 ? 0 : remaining / length;
      return {
        x: route[index].x + (route[index + 1].x - route[index].x) * ratio,
        y: route[index].y + (route[index + 1].y - route[index].y) * ratio,
      };
    }
    remaining -= length;
  }
  return route[route.length - 1];
}

function headingAlongRoute(route: Point[], lengths: number[], progress: number): number {
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let remaining = Math.max(0, Math.min(1, progress)) * total;
  for (let index = 0; index < lengths.length; index += 1) {
    if (remaining <= lengths[index] || index === lengths.length - 1) {
      return Math.atan2(route[index + 1].y - route[index].y, route[index + 1].x - route[index].x);
    }
    remaining -= lengths[index];
  }
  return 0;
}

function portById(id: string): WorldPort {
  const port = worldPorts.find((item) => item.id === id);
  if (!port) throw new Error(`Unknown port: ${id}`);
  return port;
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

  let selectedPortId = ORIGIN_ID;
  let voyageProgress = 0;
  let running = false;
  let animationFrame = 0;
  let lastFrame = 0;
  let width = 0;

  const origin = project(portById(ORIGIN_ID).longitude, portById(ORIGIN_ID).latitude);
  const destination = project(portById(DESTINATION_ID).longitude, portById(DESTINATION_ID).latitude);
  const route = findSeaRoute(origin, destination);
  const routeLengths = measureRoute(route);

  const resize = (): void => {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    const height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio * width / MAP_WIDTH, 0, 0, ratio * height / MAP_HEIGHT, 0, 0);
    draw();
  };

  const draw = (): void => {
    context.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
    const ocean = context.createLinearGradient(0, 0, MAP_WIDTH, MAP_HEIGHT);
    ocean.addColorStop(0, '#234b5b');
    ocean.addColorStop(1, '#102d3d');
    context.fillStyle = ocean;
    context.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

    context.save();
    context.strokeStyle = 'rgba(222, 210, 177, 0.17)';
    context.lineWidth = 1;
    for (let longitude = -150; longitude <= 180; longitude += 30) {
      const x = ((longitude + 180) / 360) * MAP_WIDTH;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, MAP_HEIGHT);
      context.stroke();
    }
    for (let latitude = -60; latitude <= 60; latitude += 30) {
      const y = ((85 - latitude) / 170) * MAP_HEIGHT;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(MAP_WIDTH, y);
      context.stroke();
    }
    context.restore();

    drawLand(context);

    context.save();
    context.setLineDash([9, 8]);
    context.strokeStyle = '#f2d28b';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(route[0].x, route[0].y);
    for (let index = 1; index < route.length; index += 1) {
      context.lineTo(route[index].x, route[index].y);
    }
    context.stroke();
    context.restore();

    for (const port of worldPorts) {
      const point = project(port.longitude, port.latitude);
      const selected = port.id === selectedPortId;
      context.beginPath();
      context.fillStyle = selected ? '#ffdc75' : '#f4e9cc';
      context.strokeStyle = '#412b20';
      context.lineWidth = selected ? 4 : 2;
      context.arc(point.x, point.y, selected ? 8 : 5, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.font = selected ? 'bold 17px sans-serif' : '14px sans-serif';
      context.fillStyle = '#fff2d1';
      context.shadowColor = '#071923';
      context.shadowBlur = 4;
      context.fillText(port.displayName, point.x + 10, point.y - 10);
      context.shadowBlur = 0;
    }

    const shipPoint = pointAlongRoute(route, routeLengths, voyageProgress);
    const shipAngle = headingAlongRoute(route, routeLengths, voyageProgress);
    drawShip(context, shipPoint, shipAngle);

    context.fillStyle = 'rgba(7, 24, 33, 0.72)';
    context.fillRect(18, 18, 225, 38);
    context.fillStyle = '#f6e5bd';
    context.font = 'bold 16px sans-serif';
    context.fillText(`里斯本 → 倫敦  ${Math.round(voyageProgress * 100)}%`, 30, 43);

    context.fillStyle = 'rgba(7, 24, 33, 0.65)';
    context.fillRect(18, MAP_HEIGHT - 42, 350, 25);
    context.fillStyle = '#d8e0d9';
    context.font = '13px sans-serif';
    context.fillText('航線由原型海岸遮罩自動搜尋，地圖精度仍待改善', 28, MAP_HEIGHT - 24);
  };

  const animate = (time: number): void => {
    if (!running) return;
    const elapsed = lastFrame === 0 ? 0 : Math.min(50, time - lastFrame);
    lastFrame = time;
    voyageProgress = Math.min(1, voyageProgress + elapsed / 18000);
    draw();
    if (voyageProgress >= 1) {
      running = false;
      lastFrame = 0;
      return;
    }
    animationFrame = window.requestAnimationFrame(animate);
  };

  const onCanvasClick = (event: MouseEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * MAP_WIDTH;
    const y = ((event.clientY - rect.top) / rect.height) * MAP_HEIGHT;
    let nearest: WorldPort | undefined;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const port of worldPorts) {
      const point = project(port.longitude, port.latitude);
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance < nearestDistance) {
        nearest = port;
        nearestDistance = distance;
      }
    }
    if (nearest && nearestDistance < 32) {
      selectedPortId = nearest.id;
      onSelectPort(nearest);
      draw();
    }
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener('click', onCanvasClick);
  resize();

  return {
    startVoyage: () => {
      if (running || voyageProgress >= 1) return;
      running = true;
      lastFrame = 0;
      animationFrame = window.requestAnimationFrame(animate);
    },
    pauseVoyage: () => {
      running = false;
      lastFrame = 0;
      window.cancelAnimationFrame(animationFrame);
    },
    replayVoyage: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      voyageProgress = 0;
      draw();
    },
    destroy: () => {
      running = false;
      window.cancelAnimationFrame(animationFrame);
      observer.disconnect();
      canvas.removeEventListener('click', onCanvasClick);
    },
  };
}
