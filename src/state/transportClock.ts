export interface TransportSimulationActivity {
  tradeVoyages: readonly unknown[];
  tradeConvoyVoyages: readonly unknown[];
  aiCompanies: readonly {
    fleetVoyages: readonly unknown[];
  }[];
}

/**
 * The shared simulation clock must run while any player, convoy, or rival
 * company vessel is travelling. Otherwise convoy-only and AI-only games stall.
 */
export const hasActiveTransportSimulation = (
  activity: TransportSimulationActivity,
): boolean =>
  activity.tradeVoyages.length > 0 ||
  activity.tradeConvoyVoyages.length > 0 ||
  activity.aiCompanies.some((company) => company.fleetVoyages.length > 0);
