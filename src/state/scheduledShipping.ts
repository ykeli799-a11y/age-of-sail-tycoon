export type ScheduledVoyageStatus = 'outbound' | 'atDestination' | 'returning' | undefined;

export type ScheduledShippingAction = 'dispatch' | 'return' | undefined;

/**
 * Decide the next automatic action for a scheduled vessel.
 * Direct vessels are always player-controlled; scheduled vessels wait while
 * travelling, return automatically after arrival, and start a new trip once
 * the previous return voyage has been completed and removed from state.
 */
export const getScheduledShippingAction = ({
  operationMode,
  destinationPortId,
  voyageStatus,
}: {
  operationMode: 'direct' | 'scheduled';
  destinationPortId?: string;
  voyageStatus: ScheduledVoyageStatus;
}): ScheduledShippingAction => {
  if (operationMode !== 'scheduled' || !destinationPortId) return undefined;
  if (voyageStatus === 'outbound' || voyageStatus === 'returning') return undefined;
  if (voyageStatus === 'atDestination') return 'return';
  return 'dispatch';
};
