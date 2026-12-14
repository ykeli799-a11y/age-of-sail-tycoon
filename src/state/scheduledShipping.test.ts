import { describe, expect, it } from 'vitest';
import { getScheduledShippingAction } from './scheduledShipping';

describe('scheduled shipping cycle decisions', () => {
  it('dispatches an idle scheduled ship to its configured route', () => {
    expect(getScheduledShippingAction({
      operationMode: 'scheduled',
      destinationPortId: '18',
      voyageStatus: undefined,
    })).toBe('dispatch');
  });

  it('waits while the scheduled ship is outbound or returning', () => {
    for (const voyageStatus of ['outbound', 'returning'] as const) {
      expect(getScheduledShippingAction({
        operationMode: 'scheduled',
        destinationPortId: '18',
        voyageStatus,
      })).toBeUndefined();
    }
  });

  it('automatically orders a scheduled ship home after arrival', () => {
    expect(getScheduledShippingAction({
      operationMode: 'scheduled',
      destinationPortId: '18',
      voyageStatus: 'atDestination',
    })).toBe('return');
  });

  it('starts another scheduled voyage after the previous return is completed', () => {
    // A completed return is removed from tradeVoyages, so the next state is idle.
    expect(getScheduledShippingAction({
      operationMode: 'scheduled',
      destinationPortId: '18',
      voyageStatus: undefined,
    })).toBe('dispatch');
  });

  it('never takes control of direct ships, even when they reach a destination', () => {
    expect(getScheduledShippingAction({
      operationMode: 'direct',
      destinationPortId: '18',
      voyageStatus: 'atDestination',
    })).toBeUndefined();
  });

  it('does not dispatch a scheduled ship without a configured destination', () => {
    expect(getScheduledShippingAction({
      operationMode: 'scheduled',
      destinationPortId: undefined,
      voyageStatus: undefined,
    })).toBeUndefined();
  });
});
