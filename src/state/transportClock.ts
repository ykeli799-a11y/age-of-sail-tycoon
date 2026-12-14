export interface TransportSimulationActivity {
  tradeVoyages: readonly unknown[];
  tradeConvoyVoyages: readonly unknown[];
  aiCompanies: readonly {
    fleetVoyages: readonly unknown[];
  }[];
  playerFleetShips: readonly {
    operationMode?: string;
    scheduledDestinationPortId?: string;
  }[];
}

/**
 * The shared simulation clock must run while any player, convoy, or rival
 * company vessel is travelling, and while a scheduled player ship is waiting
 * to start its next automatic voyage.
 */
export const hasActiveTransportSimulation = (
  activity: TransportSimulationActivity,
): boolean =>
  activity.tradeVoyages.length > 0 ||
  activity.tradeConvoyVoyages.length > 0 ||
  activity.aiCompanies.some((company) => company.fleetVoyages.length > 0) ||
  activity.playerFleetShips.some((ship) =>
    ship.operationMode === 'scheduled' && !!ship.scheduledDestinationPortId,
  );
