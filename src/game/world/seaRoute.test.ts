import { describe, expect, test } from 'vitest';
import { findSeaRoute, getPositionAlongSeaRoute, getPositionAtSeaRouteDistance, getSeaRouteHeading, getSeaRouteLength } from './seaRoute';

describe('sea route planning', () => {
  test('routes around a land barrier instead of crossing it', () => {
    const collisionAt = ({ x, y }: { x: number; y: number }) =>
      x === 6 && y !== 2;

    const route = findSeaRoute(
      { x: 2, y: 10 },
      { x: 10, y: 10 },
      24,
      collisionAt,
    );

    expect(route).toBeDefined();
    expect(route!.length).toBeGreaterThan(9);
    expect(route!.every((point) => !collisionAt(point))).toBe(true);
    expect(route!.some((point) => point.y === 2)).toBe(true);
  });

  test('chooses open sea over an equally close isolated water tile', () => {
    const collisionAt = ({ x, y }: { x: number; y: number }) => {
      const isolatedPond = x === 9 && y === 9;
      const openSea = x >= 11 && x <= 25 && y >= 8 && y <= 15;
      return !isolatedPond && !openSea;
    };

    const route = findSeaRoute(
      { x: 10, y: 10 },
      { x: 20, y: 10 },
      24,
      collisionAt,
    );

    expect(route).toBeDefined();
    expect(route![0]).not.toEqual({ x: 9, y: 9 });
    expect(route!.every((point) => !collisionAt(point))).toBe(true);
  });

  test('allows a diagonal sea passage when only one orthogonal side is land', () => {
    const land = new Set(['1,0']);
    const collisionAt = ({ x, y }: { x: number; y: number }) => land.has(`${x},${y}`);
    const route = findSeaRoute(
      { x: 0, y: 0 },
      { x: 2, y: 2 },
      24,
      collisionAt,
    );

    expect(route).toBeDefined();
    expect(route!.every((point) => !collisionAt(point))).toBe(true);
  });

  test('moves along the route by distance, including turns', () => {
    const route = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ];

    expect(getPositionAlongSeaRoute(route, 0)).toEqual({ x: 0, y: 0 });
    expect(getPositionAlongSeaRoute(route, 0.5)).toEqual({ x: 1, y: 0.5 });
    expect(getPositionAlongSeaRoute(route, 1)).toEqual({ x: 2, y: 1 });
  });

  test('uses the short route across the world map horizontal seam', () => {
    const route = findSeaRoute(
      { x: 2158, y: 10 },
      { x: 2, y: 10 },
      24,
      () => false,
    );

    expect(route).toBeDefined();
    expect(route!.length).toBeLessThan(8);
  });
  test('advances by physical distance and reports the actual route heading', () => {
    const route = [
      { x: 10, y: 10 },
      { x: 11, y: 10 },
      { x: 12, y: 10 },
      { x: 12, y: 11 },
    ];

    expect(getSeaRouteLength(route)).toBe(3);
    expect(getPositionAtSeaRouteDistance(route, 0.5)).toEqual({ x: 10.5, y: 10 });
    expect(getPositionAtSeaRouteDistance(route, 2.5)).toEqual({ x: 12, y: 10.5 });
    expect(getSeaRouteHeading(route, 0.5)).toBe(2);
    expect(getSeaRouteHeading(route, 2.5)).toBe(4);
  });
});
