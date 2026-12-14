import { describe, expect, it } from 'vitest';
import { hasActiveTransportSimulation } from './transportClock';

describe('transport simulation clock', () => {
  it('runs for a player voyage', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [{}],
      tradeConvoyVoyages: [],
      aiCompanies: [],
      playerFleetShips: [],
    })).toBe(true);
  });

  it('runs for a convoy even when no individual player voyage exists', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [{}],
      aiCompanies: [],
      playerFleetShips: [],
    })).toBe(true);
  });

  it('runs for rival company voyages when the player has no active voyage', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [],
      aiCompanies: [{ fleetVoyages: [{}] }],
      playerFleetShips: [],
    })).toBe(true);
  });

  it('starts the clock for a scheduled ship before its first voyage exists', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [],
      aiCompanies: [],
      playerFleetShips: [{ operationMode: 'scheduled', scheduledDestinationPortId: '7' }],
    })).toBe(true);
  });

  it('stays idle for a docked direct ship with no scheduled route', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [],
      aiCompanies: [],
      playerFleetShips: [{ operationMode: 'direct' }],
    })).toBe(false);
  });

  it('stays idle when every fleet is in port', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [],
      aiCompanies: [{ fleetVoyages: [] }],
      playerFleetShips: [],
    })).toBe(false);
  });
});
