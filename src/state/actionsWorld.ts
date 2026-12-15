import state from './state';
import { advanceTradeMarketDay } from './tradeMarket';
import { portAdjacentAt } from '../game/port/portUtils';
import createPort from '../game/port/port';
import Input from '../input';
import updateInterface from './updateInterface';
import { advanceTradeVoyagesQuarter, createQuarterlyTradeReport, updateGeneral } from './actionsPort';
import { runAICompanyQuarter } from './aiCompanies';
import { advanceWorldEvents } from './worldEvents';
import {
  getCurrent,
  getIsSummer,
  getSeaArea,
  getWind,
} from '../game/world/windCurrent';
import { START_DATE } from '../constants';
import { positionAdjacentToPort } from './selectors';
import { Position } from '../types';

export const dock = (position: Position) => {
  const portId = portAdjacentAt(position);

  if (!portId) {
    return false; // TODO show message
  }

  // TODO NPC fleet positions need to be saved as well
  const playerFleet = state.fleets[1];

  if (playerFleet.position) {
    playerFleet.position = position;
  }

  state.port = createPort(portId);
  state.portId = portId;

  Input.reset();

  updateGeneral();

  state.dayAtSea = 0;
  updateInterface.dayAtSea(state.dayAtSea);

  return true;
};

const updateProvisions = () => {
  const provisions = { water: 0, food: 0, lumber: 0, shot: 0 };
  state.fleets['1'].ships.forEach((ship) => {
    ship.cargo.forEach((item) => {
      if (Object.prototype.hasOwnProperty.call(provisions, item.type)) {
        const provisionType = item.type as keyof typeof provisions;
        provisions[provisionType] += item.quantity;
      }
    });
  });
  updateInterface.provisions(provisions);
};

export const updateWorldStatus = () => {
  const { position } = state.fleets['1'];

  if (!position) {
    throw Error('Player fleet position is not set');
  }

  const seaArea = getSeaArea(position);

  const wind = getWind(seaArea, getIsSummer(START_DATE, state.timePassed));
  const current = getCurrent(seaArea);

  state.wind = wind;
  state.current = current;

  updateInterface.indicators({
    wind,
    current,
  });
};


const QUARTER_MINUTES = 90 * 1440;
let quarterAdvanceInProgress = false;

/**
 * Resolve exactly one three-month turn. Ships, rival companies, markets and
 * events are calculated in a single batch; no per-frame or real-time clock
 * advances the simulation.
 */
export const advanceQuarter = async (): Promise<boolean> => {
  if (quarterAdvanceInProgress) return false;
  quarterAdvanceInProgress = true;

  try {
    const nextQuarter = Math.floor(state.timePassed / QUARTER_MINUTES) + 1;
    const startingTime = state.timePassed;

    // Daily market/event bookkeeping is batched inside the turn. It is not
    // connected to animation frames, timers, or elapsed real-world time.
    for (let day = 1; day <= 90; day += 1) {
      state.timePassed = startingTime + day * 1440;
      advanceTradeMarketDay();
      // Check expirations daily; event creation remains limited to ten-day boundaries.
      advanceWorldEvents();
    }

    advanceTradeVoyagesQuarter(nextQuarter);
    runAICompanyQuarter(nextQuarter);
    createQuarterlyTradeReport();
    updateGeneral();
    return true;
  } finally {
    quarterAdvanceInProgress = false;
  }
};

/** Legacy sailing scenes may call this hook; the turn-based game has no live clock. */
export const worldTimeTick = (): void => {};

export const setDockedFleetPositions = () => {
  const playerFleet = state.fleets['1'];
  if (!playerFleet.position) {
    const fallbackPortId = state.portId ?? state.tradeBasePortId ?? '1';
    playerFleet.position = positionAdjacentToPort(fallbackPortId);
  }
};

export const setSail = () => {
  state.portId = null;
  state.buildingId = null;
  updateWorldStatus();
  Input.reset();
  updateGeneral();
  updateProvisions();
};
