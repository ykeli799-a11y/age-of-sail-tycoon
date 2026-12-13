import state from './state';
import { advanceTradeMarketDay } from './tradeMarket';
import { portAdjacentAt } from '../game/port/portUtils';
import createPort from '../game/port/port';
import Input from '../input';
import updateInterface from './updateInterface';
import { advanceTradeVoyages, createQuarterlyTradeReport, updateGeneral } from './actionsPort';
import { runAICompanyQuarter } from './aiCompanies';
import { advanceWorldEvents } from './worldEvents';
import {
  getCurrent,
  getIsSummer,
  getSeaArea,
  getWind,
} from '../game/world/windCurrent';
import { START_DATE } from '../constants';
import {
  getTimeOfDay,
  positionAdjacentToPort,
  shouldUpdateWorldStatus,
} from './selectors';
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
  const provisions = {
    water: 0,
    food: 0,
    lumber: 0,
    shot: 0,
  };

  const playerFleet = state.fleets[1];

  playerFleet.ships.forEach((ship) => {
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

export const worldTimeTick = () => {
  const previousQuarter = Math.floor(state.timePassed / (90 * 1440));
  state.timePassed += 20;
  const currentQuarter = Math.floor(state.timePassed / (90 * 1440));
  if (currentQuarter > previousQuarter) {
    runAICompanyQuarter(currentQuarter);
    createQuarterlyTradeReport();
  }
  advanceTradeVoyages();

  if (shouldUpdateWorldStatus()) {
    updateWorldStatus();
  }

  if (getTimeOfDay() === 0) {
    advanceWorldEvents();
    advanceTradeMarketDay();
    updateGeneral();

    state.dayAtSea += 1;
    updateInterface.dayAtSea(state.dayAtSea);
  }
};

/*
  Restore a usable player position even when a save was made while at sea.
  The trade-voyage marker is drawn independently; the player character still
  needs a valid position so the world map can initialize.
 */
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
