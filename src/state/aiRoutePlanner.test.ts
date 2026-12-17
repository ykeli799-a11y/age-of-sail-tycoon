import { describe, expect, it } from 'vitest';
import { planAIFleetRoutes } from './aiRoutePlanner';

const shipyard = [
  { shipId: '7', industryRequirement: 200 },
  { shipId: '9', industryRequirement: 500 },
  { shipId: '10', industryRequirement: 600 },
  { shipId: '11', industryRequirement: 800 },
];

describe('planAIFleetRoutes', () => {
  it('buys real ship models using their prices and cargo capacities', () => {
    const plan = planAIFleetRoutes(
      180000,
      [
        { destinationPortId: '1', expectedProfit: 5000, routeLength: 700 },
        { destinationPortId: '2', expectedProfit: 4000, routeLength: 700 },
        { destinationPortId: '3', expectedProfit: 3000, routeLength: 700 },
      ],
      [],
      [],
      shipyard,
      900,
    );

    expect(plan.purchasedShipIds).toEqual(['7', '7', '7']);
    expect(plan.fleetCapacityShips).toBe(3);
    expect(plan.fleetCargoCapacity).toBe(330);
    expect(plan.assignments.map((item) => item.shipId)).toEqual(['7', '7', '7']);
    expect(plan.assignments.map((item) => item.shipIndex)).toEqual([0, 1, 2]);
    expect(plan.purchaseCost).toBe(7200);
  });


  it('chooses the smallest affordable ship that can carry the forecast route load', () => {
    const plan = planAIFleetRoutes(
      100000,
      [{
        destinationPortId: '2',
        expectedProfit: 5000,
        routeLength: 700,
        requiredCapacity: 500,
      }],
      [],
      [],
      shipyard,
      900,
    );

    expect(plan.assignments).toEqual([
      { destinationPortId: '2', shipId: '10', shipIndex: 0 },
    ]);
    expect(plan.purchaseCost).toBe(40000);
    expect(plan.fleetCargoCapacity).toBe(570);
  });

  it('selects a larger vessel when the return leg needs more hold space', () => {
    const plan = planAIFleetRoutes(
      100000,
      [{
        destinationPortId: '4',
        expectedProfit: 9000,
        routeLength: 700,
        requiredCapacity: 700,
      }],
      [],
      [],
      shipyard,
      900,
    );

    expect(plan.assignments).toEqual([
      { destinationPortId: '4', shipId: '11', shipIndex: 0 },
    ]);
    expect(plan.purchaseCost).toBe(60000);
    expect(plan.fleetCargoCapacity).toBe(755);
  });

  it('skips a route when earlier purchases leave no affordable ship with enough capacity', () => {
    const plan = planAIFleetRoutes(
      100000,
      [
        {
          destinationPortId: '4',
          expectedProfit: 9000,
          routeLength: 700,
          requiredCapacity: 700,
        },
        {
          destinationPortId: '5',
          expectedProfit: 8000,
          routeLength: 700,
          requiredCapacity: 700,
        },
      ],
      [],
      [],
      shipyard,
      900,
    );

    expect(plan.assignments).toEqual([
      { destinationPortId: '4', shipId: '11', shipIndex: 0 },
    ]);
    expect(plan.purchasedShipIds).toEqual(['11']);
    expect(plan.activeRoutes).toEqual(['4']);
  });

  it('keeps two ships of the same model as separate assignable vessels', () => {
    const plan = planAIFleetRoutes(
      10000,
      [
        { destinationPortId: '2', expectedProfit: 800, routeLength: 700 },
        { destinationPortId: '3', expectedProfit: 700, routeLength: 700 },
      ],
      [],
      ['11', '11'],
      [],
      900,
    );

    expect(plan.assignments.map((item) => item.shipIndex)).toEqual([0, 1]);
    expect(plan.fleetShipIds).toEqual(['11', '11']);
  });

  it('does not reassign a vessel that is already at sea', () => {
    const plan = planAIFleetRoutes(
      10000,
      [{ destinationPortId: '2', expectedProfit: 800, routeLength: 700 }],
      [],
      ['10', '10'],
      [],
      900,
      [0],
    );

    expect(plan.assignments).toEqual([
      { destinationPortId: '2', shipId: '10', shipIndex: 1 },
    ]);
  });

  it('uses owned vessels before purchasing new ones', () => {
    const plan = planAIFleetRoutes(
      10000,
      [{ destinationPortId: '2', expectedProfit: 800, routeLength: 700 }],
      [],
      ['10'],
      shipyard,
      900,
    );

    expect(plan.purchasedShipIds).toEqual([]);
    expect(plan.assignments).toEqual([
      { destinationPortId: '2', shipId: '10', shipIndex: 0 },
    ]);
    expect(plan.fleetCargoCapacity).toBe(570);
  });

  it('respects ship range and does not assign a coastal ship to a long route', () => {
    const plan = planAIFleetRoutes(
      10000,
      [{ destinationPortId: '2', expectedProfit: 800, routeLength: 700 }],
      [],
      ['19'],
      [{ shipId: '19', industryRequirement: 100 }],
      900,
    );

    expect(plan.activeRoutes).toEqual([]);
    expect(plan.fleetShipIds).toEqual(['19']);
  });

  it('requires shipyard industry and sufficient reserve before buying', () => {
    const unavailable = planAIFleetRoutes(
      180000,
      [{ destinationPortId: '1', expectedProfit: 5000, routeLength: 700 }],
      [],
      [],
      [{ shipId: '11', industryRequirement: 1000 }],
      800,
    );
    const unaffordable = planAIFleetRoutes(
      10000,
      [{ destinationPortId: '1', expectedProfit: 5000, routeLength: 700 }],
      [],
      [],
      shipyard,
      900,
    );

    expect(unavailable.activeRoutes).toEqual([]);
    expect(unaffordable.activeRoutes).toEqual([]);
  });

  it('does not impose a fixed three-route ceiling', () => {
    const plan = planAIFleetRoutes(
      500000,
      Array.from({ length: 8 }, (_, index) => ({
        destinationPortId: String(index + 1),
        expectedProfit: 10000 - index,
        routeLength: 700,
      })),
      [],
      [],
      shipyard,
      900,
    );

    expect(plan.activeRoutes.length).toBeGreaterThan(3);
  });
});
