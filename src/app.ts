import Assets from './assets';
import { SAVED_STATE_KEY } from './constants';
import Input from './input';
import PercentNextMove from './percentNextMove';
import renderInterface from './interface/Interface';
import createWorld from './game/world/world';
import createPort from './game/port/port';

import state, { saveState } from './state/state';
import { updateGeneral } from './state/actionsPort';
import { setDockedFleetPositions, worldTimeTick } from './state/actionsWorld';
import { hasActiveTransportSimulation } from './state/transportClock';

type VoyageWorld = ReturnType<typeof createWorld>;

const start = async () => {
  // Complete a pending restart before any initialization or autosave can run.
  if (window.sessionStorage.getItem('restartGame') === '1') {
    window.localStorage.removeItem(SAVED_STATE_KEY);
    window.sessionStorage.removeItem('restartGame');
  }

  await Assets.load();
  Input.setup();

  await renderInterface();

  updateGeneral();

  setDockedFleetPositions();

  // Autosave every three seconds, and again when the page is backgrounded or closed.
  window.setInterval(saveState, 3000);
  window.addEventListener('pagehide', saveState);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveState();
  });
  window.addEventListener('game:save', () => {
    const saved = saveState();
    window.dispatchEvent(new CustomEvent('game:save-result', { detail: { saved } }));
  });

  const voyageWorlds = new Map<number, VoyageWorld>();

  const loop = () => {
    const transportSimulationActive = hasActiveTransportSimulation({
      tradeVoyages: state.tradeVoyages,
      tradeConvoyVoyages: state.tradeConvoyVoyages,
      aiCompanies: state.aiCompanies,
      playerFleetShips: state.fleets['1'].ships,
    });

    if (state.portId !== null) {
      if (!state.port) {
        state.port = createPort(state.portId);
      }

      if (state.buildingId === null) {
        // The port scene updates PercentNextMove itself. Do not update the
        // shared clock here as well, or the second update skips character
        // movement on nearly every frame and makes directional input stutter.
        state.port.update();
        if (PercentNextMove.get() === 0 && transportSimulationActive) {
          worldTimeTick();
        }
        state.port.draw();
      } else {
        // Building screens do not run the port scene update, so advance the
        // shared clock here to keep dispatched ships moving at the same rate.
        PercentNextMove.update();
        if (PercentNextMove.get() === 0 && transportSimulationActive) {
          worldTimeTick();
        }
      }

      // Each dispatched ship gets its own canvas, camera and world renderer.
      // Advance the shared simulation clock exactly once per frame, regardless
      // of how many ships are currently sailing.
      const activeShipNumbers = state.tradeVoyages.map((voyage) => voyage.shipNumber);
      activeShipNumbers.forEach((shipNumber) => {
        const canvasId = `voyage-camera-${shipNumber}`;
        const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
        if (!canvas) return; // React mounts newly-created voyage panels on its next render.
        let voyageWorld = voyageWorlds.get(shipNumber);
        if (!voyageWorld) {
          voyageWorld = createWorld(canvasId, shipNumber);
          voyageWorlds.set(shipNumber, voyageWorld);
        }
      });
      for (const shipNumber of voyageWorlds.keys()) {
        if (!activeShipNumbers.includes(shipNumber)) voyageWorlds.delete(shipNumber);
      }
      voyageWorlds.forEach((voyageWorld) => voyageWorld.draw());
    } else {
      if (!state.world) {
        state.world = createWorld();
      }

      state.world.update();
      state.world.draw();
    }

    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
};

void start();
