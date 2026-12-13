import Input from '../../input';
import type { Position } from '../../types';
import { Map } from '../../map';
import createWorldPlayer from './worldPlayer';
import createWorldNpc, { WorldNpc } from './worldNpc';
import state from '../../state/state';
import type { Ship } from './fleets';
import { hasOars } from './worldUtils';
import { dock } from '../../state/actionsWorld';
import { isAdjacentToPort, portAdjacentAt } from '../port/portUtils';

const FRAMES_PER_SHIP = 8;
const SHIP_VARIANTS = 2;

export const getStartFrame = (flagship: Ship, isPlayer = false) => {
  const startFrame = hasOars(flagship.id) ? 0 : FRAMES_PER_SHIP;

  return isPlayer ? startFrame : startFrame + FRAMES_PER_SHIP * SHIP_VARIANTS;
};

const createWorldCharacters = (map: Map) => {
  const playerFleet = state.fleets[1];

  if (!playerFleet.position) {
    throw Error('Player fleet has no position');
  }

  const player = createWorldPlayer(
    playerFleet.position,
    getStartFrame(playerFleet.ships[0], true),
    'n',
  );

  const npcs: WorldNpc[] = [];

  // A ship leaves port while still inside the departure port's docking radius.
  // Only clear that port's lock; nearby ports must remain available for docking.
  let departurePortId = portAdjacentAt(playerFleet.position);
  let canDock = false;

  for (let id = 2; id <= Object.keys(state.fleets).length; id += 1) {
    const { position, ships } = state.fleets[id];

    if (!position) {
      throw Error('NPC fleet has no position');
    }

    npcs.push(createWorldNpc(position, getStartFrame(ships[0]), 'n', true));
  }

  const collision = (position: Position) => map.collisionAt(position);

  return {
    update: () => {
      player.update();

      const playerPosition = player.position();

      if (state.tradeMapView && state.tradeVoyages.length === 0) {
        state.tradeMapView = false;
        canDock = true;
      }

      // Unlock after leaving the departure port, not after leaving every
      // nearby port. Closely spaced ports (such as Seville and Ceuta) must
      // still be reachable without sailing away from both harbors.
      if (departurePortId && !isAdjacentToPort(playerPosition, departurePortId)) {
        canDock = true;
        departurePortId = null;
      } else if (!departurePortId && !portAdjacentAt(playerPosition)) {
        canDock = true;
      }

      if (canDock && Input.getPressedE() && dock(playerPosition)) {
        canDock = false;
        player.setHeading('');
        return;
      }

      const direction = Input.getDirection({ includeOrdinal: true });

      // this check allows the player to keep their heading even after releasing input
      if (direction) {
        player.setHeading(direction);
      }

      player.updateSpeed();

      const heading = player.heading();

      if (heading) {
        player.move(heading, collision);
      }

      npcs.forEach((npc) => {
        npc.update();

        if (!npc.shouldMove()) {
          return;
        }

        npc.move();

        // if (collision(npc)) {
        //   npc.undoMove();
        // }
      });
    },
    player: () => player,
    npcs: () => npcs,
  };
};

export type WorldCharacters = ReturnType<typeof createWorldCharacters>;

export default createWorldCharacters;
