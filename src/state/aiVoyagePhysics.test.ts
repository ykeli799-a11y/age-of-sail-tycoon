import { describe, expect, it } from 'vitest';
import { getAISeaTravelDays, getAIShipSpeedKnots } from './aiVoyagePhysics';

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
});
