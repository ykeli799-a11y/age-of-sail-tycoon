import { describe, expect, it } from 'vitest';
import { getRegionalEventPortIds } from './worldEvents';

describe('regional world events', () => {
  it('selects only the 42 ports connected to the active Northern Europe–Mediterranean route matrix', () => {
    const portIds = getRegionalEventPortIds();

    expect(portIds).toHaveLength(42);
    expect(portIds).toContain('1');
    expect(portIds).not.toContain('100');
    expect(new Set(portIds).size).toBe(42);
  });
});
