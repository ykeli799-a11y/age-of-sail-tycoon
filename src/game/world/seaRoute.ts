import type { Position } from '../../types';
import { WORLD_MAP_COLUMNS } from '../../constants';
import { getFromToAccountingForWrapAround } from './sharedUtils';

type HeapNode = { index: number; cost: number };

const push = (heap: HeapNode[], node: HeapNode) => {
  heap.push(node);
  let index = heap.length - 1;
  while (index > 0) {
    const parent = Math.floor((index - 1) / 2);
    if (heap[parent].cost <= node.cost) break;
    heap[index] = heap[parent];
    index = parent;
  }
  heap[index] = node;
};

const pop = (heap: HeapNode[]): HeapNode | undefined => {
  if (!heap.length) return undefined;
  const first = heap[0];
  const last = heap.pop()!;
  if (heap.length) {
    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= heap.length) break;
      const child =
        right < heap.length && heap[right].cost < heap[left].cost
          ? right
          : left;
      if (heap[child].cost >= last.cost) break;
      heap[index] = heap[child];
      index = child;
    }
    heap[index] = last;
  }
  return first;
};

const nearestWater = (
  position: Position,
  rows: number,
  collisionAt: (position: Position) => boolean,
): Position | undefined => {
  const originX = ((Math.round(position.x) % WORLD_MAP_COLUMNS) + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS;
  const originY = Math.round(position.y);

  for (let radius = 0; radius <= 48; radius += 1) {
    let best: Position | undefined;
    let bestWaterNeighbors = -1;

    // A port can sit beside a tiny inland pond or disconnected harbor pixel.
    // When several water tiles are equally close, prefer the one connected to
    // the broader sea instead of whichever tile happens to be visited first.
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const x = (originX + dx + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS;
        const y = originY + dy;
        if (y < 0 || y >= rows || collisionAt({ x, y })) continue;

        let waterNeighbors = 0;
        for (let neighborY = -1; neighborY <= 1; neighborY += 1) {
          for (let neighborX = -1; neighborX <= 1; neighborX += 1) {
            if (neighborX === 0 && neighborY === 0) continue;
            const neighbor = {
              x: (x + neighborX + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS,
              y: y + neighborY,
            };
            if (neighbor.y >= 0 && neighbor.y < rows && !collisionAt(neighbor)) {
              waterNeighbors += 1;
            }
          }
        }

        if (waterNeighbors > bestWaterNeighbors) {
          best = { x, y };
          bestWaterNeighbors = waterNeighbors;
        }
      }
    }

    if (best) return best;
  }
  return undefined;
};

const heuristic = (x: number, y: number, end: Position) => {
  const rawX = Math.abs(end.x - x);
  const dx = Math.min(rawX, WORLD_MAP_COLUMNS - rawX);
  const dy = Math.abs(end.y - y);
  const diagonal = Math.min(dx, dy);
  return dx + dy + (Math.SQRT2 - 2) * diagonal;
};

/**
 * Finds a navigable route across the original world tilemap.
 * Land collision is checked for every tile; diagonal movement is blocked only when
 * both adjacent orthogonal tiles are land, preserving narrow navigable channels.
 */
export const findSeaRoute = (
  start: Position,
  end: Position,
  rows: number,
  collisionAt: (position: Position) => boolean,
  maxVisitedNodesOverride?: number,
): Position[] | undefined => {
  const from = nearestWater(start, rows, collisionAt);
  const to = nearestWater(end, rows, collisionAt);
  if (!from || !to) return undefined;

  const total = WORLD_MAP_COLUMNS * rows;
  const startIndex = from.y * WORLD_MAP_COLUMNS + from.x;
  const endIndex = to.y * WORLD_MAP_COLUMNS + to.x;
  if (startIndex === endIndex) return [start, to, end];

  // Long ocean voyages often need to search around entire continents.
  // A 30k ceiling made transatlantic and Indian Ocean routes fail even when
  // a navigable connection existed. Scale the budget with route distance,
  // while keeping a hard ceiling for mobile browsers.
  const directDistance = heuristic(from.x, from.y, to);
  const MAX_VISITED_NODES = Number.isFinite(maxVisitedNodesOverride)
    ? Math.max(30000, Math.min(450000, Math.floor(maxVisitedNodesOverride!)))
    : Math.min(450000, Math.max(30000, Math.ceil(directDistance * 180)));
  const costs = new Map<number, number>();
  const parents = new Map<number, number>();
  const closed = new Set<number>();
  const heap: HeapNode[] = [];

  costs.set(startIndex, 0);
  push(heap, {
    index: startIndex,
    cost: heuristic(from.x, from.y, to),
  });

  const directions = [
    [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2],
  ];
  let visited = 0;

  while (heap.length && visited < Math.min(total, MAX_VISITED_NODES)) {
    const current = pop(heap)!;
    if (closed.has(current.index)) continue;
    closed.add(current.index);
    visited += 1;

    if (current.index === endIndex) {
      const path: Position[] = [];
      let index = endIndex;
      while (index !== -1) {
        path.push({
          x: index % WORLD_MAP_COLUMNS,
          y: Math.floor(index / WORLD_MAP_COLUMNS),
        });
        if (index === startIndex) break;
        index = parents.get(index) ?? -1;
      }
      if (path[path.length - 1].x !== from.x || path[path.length - 1].y !== from.y) {
        return undefined;
      }
      path.reverse();
      return path;
    }

    const x = current.index % WORLD_MAP_COLUMNS;
    const y = Math.floor(current.index / WORLD_MAP_COLUMNS);
    const currentCost = costs.get(current.index) ?? Number.POSITIVE_INFINITY;

    for (const [dx, dy, stepCost] of directions) {
      const nextX = (x + dx + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS;
      const nextY = y + dy;
      if (nextY < 0 || nextY >= rows) continue;
      const next = { x: nextX, y: nextY };
      if (closed.has(nextY * WORLD_MAP_COLUMNS + nextX) || collisionAt(next)) continue;

      if (dx !== 0 && dy !== 0) {
        if (
          collisionAt({ x: (x + dx + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS, y }) &&
          collisionAt({ x, y: nextY })
        ) continue;
      }

      const nextIndex = nextY * WORLD_MAP_COLUMNS + nextX;
      const nextCost = currentCost + stepCost;
      if (nextCost >= (costs.get(nextIndex) ?? Number.POSITIVE_INFINITY)) continue;
      costs.set(nextIndex, nextCost);
      parents.set(nextIndex, current.index);
      push(heap, {
        index: nextIndex,
        cost: nextCost + heuristic(nextX, nextY, to),
      });
    }
  }

  return undefined;
};

export const getPositionAlongSeaRoute = (
  route: Position[],
  progress: number,
): Position => {
  if (route.length < 2) return route[0] || { x: 0, y: 0 };
  const segments: number[] = [];
  let total = 0;

  for (let i = 1; i < route.length; i += 1) {
    const dx = getFromToAccountingForWrapAround(route[i - 1].x, route[i].x);
    const dy = route[i].y - route[i - 1].y;
    const length = Math.hypot(dx, dy);
    segments.push(length);
    total += length;
  }

  let remaining = Math.max(0, Math.min(1, progress)) * total;
  for (let i = 0; i < segments.length; i += 1) {
    if (remaining <= segments[i] || i === segments.length - 1) {
      const fraction = segments[i] === 0 ? 0 : remaining / segments[i];
      const dx = getFromToAccountingForWrapAround(route[i].x, route[i + 1].x);
      return {
        x: ((route[i].x + dx * fraction) % WORLD_MAP_COLUMNS + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS,
        y: route[i].y + (route[i + 1].y - route[i].y) * fraction,
      };
    }
    remaining -= segments[i];
  }
  return route[route.length - 1];
};


export const getSeaRouteLength = (route: Position[]): number => {
  let total = 0;
  for (let index = 1; index < route.length; index += 1) {
    const dx = getFromToAccountingForWrapAround(route[index - 1].x, route[index].x);
    const dy = route[index].y - route[index - 1].y;
    total += Math.hypot(dx, dy);
  }
  return total;
};

export const getPositionAtSeaRouteDistance = (
  route: Position[],
  distance: number,
): Position => {
  if (!route.length) return { x: 0, y: 0 };
  let remaining = Math.max(0, distance);
  for (let index = 1; index < route.length; index += 1) {
    const from = route[index - 1];
    const to = route[index];
    const dx = getFromToAccountingForWrapAround(from.x, to.x);
    const dy = to.y - from.y;
    const segmentLength = Math.hypot(dx, dy);
    if (remaining <= segmentLength || index === route.length - 1) {
      const fraction = segmentLength === 0 ? 0 : Math.min(1, remaining / segmentLength);
      return {
        x: ((from.x + dx * fraction) % WORLD_MAP_COLUMNS + WORLD_MAP_COLUMNS) % WORLD_MAP_COLUMNS,
        y: from.y + dy * fraction,
      };
    }
    remaining -= segmentLength;
  }
  return route[route.length - 1];
};

export const getSeaRouteHeading = (route: Position[], distance: number): number => {
  if (route.length < 2) return 0;
  let remaining = Math.max(0, distance);
  for (let index = 1; index < route.length; index += 1) {
    const from = route[index - 1];
    const to = route[index];
    const dx = getFromToAccountingForWrapAround(from.x, to.x);
    const dy = to.y - from.y;
    const segmentLength = Math.hypot(dx, dy);
    if (remaining <= segmentLength || index === route.length - 1) {
      const angle = Math.atan2(dx, -dy);
      return ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
    }
    remaining -= segmentLength;
  }
  return 0;
};
