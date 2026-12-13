import { describe, expect, it } from 'vitest';
import { planAIPassengerRoutes } from './aiRoutePlanner';

describe('planAIPassengerRoutes', () => {
  it('scales passenger capacity with operating capital instead of a fixed route limit', () => {
    const candidates = Array.from({ length: 12 }, (_, index) => ({
      destinationPortId: String(index + 1),
      passengerCount: 30,
      expectedProfit: 1000 - index,
    }));
    const smaller = planAIPassengerRoutes(90000, candidates, []);
    const larger = planAIPassengerRoutes(300000, candidates, []);
    expect(smaller.activeRoutes.length).toBeGreaterThan(0);
    expect(larger.activeRoutes.length).toBeGreaterThan(smaller.activeRoutes.length);
    expect(larger.activeRoutes.length).toBeLessThan(candidates.length);
  });

  it('suspends loss-making routes and adds profitable alternatives', () => {
    const plan = planAIPassengerRoutes(
      180000,
      [
        { destinationPortId: '1', passengerCount: 20, expectedProfit: -50 },
        { destinationPortId: '2', passengerCount: 25, expectedProfit: 800 },
        { destinationPortId: '3', passengerCount: 30, expectedProfit: 700 },
      ],
      ['1'],
    );
    expect(plan.activeRoutes).toContain('2');
    expect(plan.activeRoutes).toContain('3');
    expect(plan.routesAdded).toBe(2);
    expect(plan.routesSuspended).toBe(1);
  });

  it('does not operate routes when there is no funded capacity', () => {
    const plan = planAIPassengerRoutes(10000, [
      { destinationPortId: '1', passengerCount: 10, expectedProfit: 100 },
    ], ['1']);
    expect(plan.passengerCapacity).toBe(0);
    expect(plan.activeRoutes).toEqual([]);
    expect(plan.routesSuspended).toBe(1);
  });
});
