import { describe, expect, it } from 'vitest';
import { hasActiveTransportSimulation } from './transportClock';

describe('transport simulation clock', () => {
  it('runs for a player voyage', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [{}],
      tradeConvoyVoyages: [],
      aiCompanies: [],
    })).toBe(true);
  });

  it('runs for a convoy even when no individual player voyage exists', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [{}],
      aiCompanies: [],
    })).toBe(true);
  });

  it('runs for rival company voyages when the player has no active voyage', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [],
      aiCompanies: [{ fleetVoyages: [{}] }],
    })).toBe(true);
  });

  it('stays idle when every fleet is in port', () => {
    expect(hasActiveTransportSimulation({
      tradeVoyages: [],
      tradeConvoyVoyages: [],
      aiCompanies: [{ fleetVoyages: [] }],
    })).toBe(false);
  });
});
