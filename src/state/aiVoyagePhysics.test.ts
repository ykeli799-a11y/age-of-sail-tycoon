import { describe, expect, it } from 'vitest';
import {
  advanceAIVoyage,
  getAISeaTravelDays,
  getAIShipSpeedKnots,
} from './aiVoyagePhysics';

describe('AI voyage physics', () => {
  it('uses ship power, handling and durability to produce different speeds', () => {
    expect(getAIShipSpeedKnots('7')).toBeGreaterThan(getAIShipSpeedKnots('11'));
    expect(getAIShipSpeedKnots('19')).toBeGreaterThan(0);
  });

  it('increases travel time with route distance', () => {
    expect(getAISeaTravelDays(300, '10')).toBeGreaterThan(
      getAISeaTravelDays(100, '10'),
    );
  });

  it('uses the same ship performance consistently for both route lengths', () => {
    const shortRouteDays = getAISeaTravelDays(100, '10');
    const longRouteDays = getAISeaTravelDays(200, '10');
    expect(longRouteDays).toBeGreaterThanOrEqual(shortRouteDays);
  });

  it('rejects unknown ships and invalid distances', () => {
    expect(getAISeaTravelDays(100, 'unknown')).toBe(Number.POSITIVE_INFINITY);
    expect(getAISeaTravelDays(0, '10')).toBe(Number.POSITIVE_INFINITY);
  });

  it('keeps an outbound voyage in progress when it exceeds one quarter', () => {
    expect(advanceAIVoyage(
      { status: 'outbound', remainingDays: 120, returnDays: 120 },
      90,
    )).toEqual({
      status: 'outbound',
      remainingDays: 30,
      arrived: false,
      completed: false,
    });
  });

  it('records arrival and preserves the remaining return journey', () => {
    expect(advanceAIVoyage(
      { status: 'outbound', remainingDays: 60, returnDays: 50 },
      90,
    )).toEqual({
      status: 'returning',
      remainingDays: 20,
      arrived: true,
      completed: false,
    });
  });

  it('completes both legs when the remaining quarter covers the return trip', () => {
    expect(advanceAIVoyage(
      { status: 'outbound', remainingDays: 40, returnDays: 30 },
      90,
    )).toEqual({
      status: 'completed',
      remainingDays: 0,
      arrived: true,
      completed: true,
    });
  });

  it('completes an existing return leg when enough quarter days remain', () => {
    expect(advanceAIVoyage(
      { status: 'returning', remainingDays: 45, returnDays: 45 },
      90,
    )).toEqual({
      status: 'completed',
      remainingDays: 0,
      arrived: false,
      completed: true,
    });
  });

  it('keeps a return voyage in progress across a quarter boundary', () => {
    expect(advanceAIVoyage(
      { status: 'returning', remainingDays: 125, returnDays: 125 },
      90,
    )).toEqual({
      status: 'returning',
      remainingDays: 35,
      arrived: false,
      completed: false,
    });
  });

  it('completes a return voyage in the following quarter without a second arrival event', () => {
    expect(advanceAIVoyage(
      { status: 'returning', remainingDays: 35, returnDays: 125 },
      90,
    )).toEqual({
      status: 'completed',
      remainingDays: 0,
      arrived: false,
      completed: true,
    });
  });
});
