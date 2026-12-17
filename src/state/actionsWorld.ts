import state from './state';
import { portAdjacentAt } from '../game/port/portUtils';
import createPort from '../game/port/port';
import Input from '../input';
import updateInterface from './updateInterface';
import { applyPendingTradeShipDispatches, createQuarterlyTradeReport, updateGeneral } from './actionsPort';
import { runUnifiedTransportQuarter } from './unifiedTransportQuarter';
import { advanceWorldEvents } from './worldEvents';
import { settleSubsidiaryQuarterlyCosts } from './actionsSubsidiaries';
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
 * Resolve exactly one three-month turn. Player ships, rival fleets and
 * random events are calculated in a single batch; no real-time clock advances
 * the simulation.
 */
export const advanceQuarter = async (): Promise<boolean> => {
  if (quarterAdvanceInProgress) return false;
  quarterAdvanceInProgress = true;

  try {
    if (!applyPendingTradeShipDispatches()) return false;

    const nextQuarter = Math.floor(state.timePassed / QUARTER_MINUTES) + 1;
    const startingTime = state.timePassed;

    // Event expirations and scheduled event generation are batched inside
    // the turn, never connected to animation frames or real-world time.
    for (let day = 1; day <= 90; day += 1) {
      state.timePassed = startingTime + day * 1440;
      // Check expirations daily; event creation remains limited to ten-day boundaries.
      advanceWorldEvents();
    }

    runUnifiedTransportQuarter(nextQuarter);
    const subsidiaryCost = settleSubsidiaryQuarterlyCosts();
    createQuarterlyTradeReport(subsidiaryCost);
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
