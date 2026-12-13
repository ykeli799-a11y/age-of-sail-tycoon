import { describe, expect, it } from 'vitest';
import { planAIFleetRoutes } from './aiRoutePlanner';

describe('planAIFleetRoutes', () => {
  it('scales the shared fleet with company capital without a fixed route ceiling', () => {
    const candidates = Array.from({ length: 12 }, (_, index) => ({
      destinationPortId: String(index + 1),
      expectedProfit: 1000 - index,
    }));
    const smaller = planAIFleetRoutes(90000, candidates, []);
    const larger = planAIFleetRoutes(500000, candidates, []);
    expect(smaller.fleetCapacityShips).toBeGreaterThan(0);
    expect(larger.fleetCapacityShips).toBeGreaterThan(smaller.fleetCapacityShips);
    expect(larger.activeRoutes).toHaveLength(candidates.length);
  });

  it('keeps profitable routes and replaces routes that are no longer profitable', () => {
    const plan = planAIFleetRoutes(
      180000,
      [
        { destinationPortId: '1', expectedProfit: -50 },
        { destinationPortId: '2', expectedProfit: 800 },
        { destinationPortId: '3', expectedProfit: 700 },
      ],
      ['1'],
    );
    expect(plan.activeRoutes).toEqual(['2', '3']);
    expect(plan.routesAdded).toBe(2);
    expect(plan.routesSuspended).toBe(1);
  });

  it('does not allocate ships when cash cannot fund the reserve and a vessel', () => {
    const plan = planAIFleetRoutes(10000, [
      { destinationPortId: '1', expectedProfit: 100 },
    ], ['1']);
    expect(plan.fleetCapacityShips).toBe(0);
    expect(plan.activeRoutes).toEqual([]);
    expect(plan.routesSuspended).toBe(1);
  });

  it('allocates at most one ship to each destination route', () => {
    const plan = planAIFleetRoutes(300000, [
      { destinationPortId: '8', expectedProfit: 1000 },
      { destinationPortId: '8', expectedProfit: 900 },
      { destinationPortId: '9', expectedProfit: 800 },
    ], []);
    expect(plan.activeRoutes.filter((id) => id === '8')).toHaveLength(1);
  });
});
