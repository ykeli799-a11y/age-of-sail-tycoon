import { describe, expect, test } from 'vitest';
import {
  calculateRegionalRouteMatrix,
  getMapDistance,
  getPortDirection,
  getRegionalPorts,
  getRegionalRoutePairCount,
  type RegionalPortNode,
} from './portRouteNetwork';

describe('regional port route data', () => {
  test('includes all original markets from Iberia through Northern Europe and the Mediterranean', () => {
    const ports = getRegionalPorts();
    expect(ports.length).toBe(42);
    expect(ports.every((port) => ['1', '2', '3', '4', '5'].includes(port.marketId))).toBe(true);
    expect(ports.some((port) => port.name === 'Lisbon')).toBe(true);
    expect(ports.some((port) => port.name === 'London')).toBe(true);
    expect(ports.some((port) => port.name === 'Bordeaux')).toBe(true);
    expect(ports.some((port) => port.name === 'Algiers')).toBe(true);
    expect(ports.some((port) => port.name === 'Istanbul')).toBe(true);
    expect(ports.some((port) => port.name === 'Athens')).toBe(true);
    expect(ports.some((port) => port.name === 'Havana')).toBe(false);
    expect(getRegionalRoutePairCount(ports)).toBe(1722);
  });

  test('calculates wrapped map distance and eight-way direction', () => {
    expect(getMapDistance({ x: 2158, y: 10 }, { x: 2, y: 10 })).toBe(4);
    expect(getPortDirection({ x: 10, y: 10 }, { x: 10, y: 2 })).toBe('北');
    expect(getPortDirection({ x: 10, y: 10 }, { x: 18, y: 10 })).toBe('東');
    expect(getPortDirection({ x: 10, y: 10 }, { x: 10, y: 10 })).toBe('同港');
  });

  test('uses the original sea collision path distance and stores both directions', () => {
    const ports: RegionalPortNode[] = [
      { id: '1', name: 'West', position: { x: 2, y: 10 }, marketId: '2', marketName: 'Northern Europe' },
      { id: '2', name: 'East', position: { x: 10, y: 10 }, marketId: '2', marketName: 'Northern Europe' },
    ];
    const records = calculateRegionalRouteMatrix({
      tilemapRows: 24,
      seaCollisionAt: ({ x, y }) => x === 6 && y !== 2,
    }, ports);

    expect(records).toHaveLength(2);
    expect(records[0].routeFound).toBe(true);
    expect(records[0].seaDistance).toBeGreaterThan(records[0].mapDistance);
    expect(records[1].seaDistance).toBe(records[0].seaDistance);
    expect(records[1].direction).toBe('西');
  });
});
