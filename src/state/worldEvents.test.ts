import { describe, expect, it } from 'vitest';
import { getRegionalEventPortIds, advanceWorldEvents } from './worldEvents';
import state from './state';

describe('regional world events', () => {
  it('selects only the 42 ports connected to the active Northern Europe–Mediterranean route matrix', () => {
    const portIds = getRegionalEventPortIds();

    expect(portIds).toHaveLength(42);
    expect(portIds).toContain('1');
    expect(portIds).not.toContain('100');
    expect(new Set(portIds).size).toBe(42);
  });
});

describe('world event timing', () => {
  it('announces an event on its exact expiry day during a quarterly batch', () => {
    const previousTime = state.timePassed;
    const previousEvents = state.worldEvents;
    const previousNews = state.worldNews;
    try {
      state.timePassed = 16 * 1440;
      state.worldEvents = [{
        id: 'festival-expiry-test',
        type: 'festival',
        title: '城市盛大節慶',
        description: '測試事件',
        scope: 'city',
        portId: '1',
        startedDay: 10,
        endsDay: 17,
        priceMultiplier: 1.18,
        stockMultiplier: 0.82,
      }];
      state.worldNews = [];

      advanceWorldEvents();
      expect(state.worldEvents).toHaveLength(1);

      state.timePassed = 17 * 1440;
      advanceWorldEvents();
      expect(state.worldEvents).toHaveLength(0);
      expect(state.worldNews[0]?.day).toBe(17);
      expect(state.worldNews[0]?.headline).toContain('結束');
    } finally {
      state.timePassed = previousTime;
      state.worldEvents = previousEvents;
      state.worldNews = previousNews;
    }
  });
});
