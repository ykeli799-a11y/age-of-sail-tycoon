import Assets from '../../assets';
import createMap from '../../map';
import PercentNextMove from '../../percentNextMove';
import createWorldCharacters, { getStartFrame } from './worldCharacters';
import { getTimeOfDay } from '../../state/selectors';
import { worldTimeTick } from '../../state/actionsWorld';
import {
  drawCamera,
  drawCharacter,
  getCameraPosition,
  getFromToAccountingForWrapAround,
} from './sharedUtils';
import { TILE_SIZE } from '../../constants';
import state from '../../state/state';
import type { TradeVoyage } from '../../state/state';
import { getPortData } from '../port/portUtils';
import { t } from '../../i18n/zhHant';
import { findSeaRoute, getSeaRouteHeading } from './seaRoute';
import { shipData } from '../../data/shipData';

const compassArrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

const getTradeShipPosition = (voyage: TradeVoyage, route: ReturnType<typeof findSeaRoute>) =>
  voyage.position || route?.[0];

const createWorld = (canvasId = 'camera', tradeShipNumber?: number) => {
  const canvas = document.getElementById(canvasId) as HTMLCanvasElement;
  if (!canvas) throw Error(`World canvas not found: ${canvasId}`);
  const context = canvas.getContext('2d', { alpha: false })!;

  const width = canvas.width / TILE_SIZE;
  const height = canvas.height / TILE_SIZE;

  const map = createMap([Math.ceil(width + 1), Math.ceil(height + 1)]);

  const characters = createWorldCharacters(map);

  return {
    update: () => {
      PercentNextMove.update();

      if (PercentNextMove.get() !== 0) {
        return;
      }

      worldTimeTick();

      characters.update();
    },
    // The port scene owns the shared movement clock while the inset is open.
    updateVoyagesOnly: () => {
      // Advance the same 67ms movement clock used by direct player sailing.
      // Without this update, the value stays at zero in port and the trade
      // ship would receive one full game tick on every animation frame.
      PercentNextMove.update();
      if (PercentNextMove.get() === 0) {
        worldTimeTick();
      }
    },
    draw: () => {
      const player = characters.player();
      const voyages = state.tradeVoyages.filter((voyage) =>
        Boolean(state.fleets['1'].ships[voyage.shipNumber]) &&
        (tradeShipNumber === undefined || voyage.shipNumber === tradeShipNumber),
      );
      const firstVoyage = voyages[0];
      const firstRoute = firstVoyage
        ? findSeaRoute(
            getPortData(firstVoyage.originPortId).position,
            getPortData(firstVoyage.destinationPortId).position,
            map.tilemapRows,
            map.seaCollisionAt,
          )
        : undefined;
      const firstPosition = firstVoyage
        ? getTradeShipPosition(firstVoyage, firstRoute)
        : undefined;
      const cameraTarget = firstPosition
        ? { position: () => firstPosition, width: 2, height: 2 }
        : player;
      const camera = getCameraPosition(
        cameraTarget,
        { width, height },
        map,
        PercentNextMove.get(),
        true,
      );

      drawCamera(context, { ...camera, width, height }, map, getTimeOfDay());

      if (tradeShipNumber === undefined) {
        characters.npcs().forEach((npc) => {
          drawCharacter(context, Assets.images('worldShips'), npc, camera, PercentNextMove.get());
        });
      }

      // Draw every dispatched ship, not only tradeVoyages[0].
      voyages.forEach((voyage, index) => {
        const tradeShip = state.fleets['1'].ships[voyage.shipNumber];
        const route = findSeaRoute(
          getPortData(voyage.originPortId).position,
          getPortData(voyage.destinationPortId).position,
          map.tilemapRows,
          map.seaCollisionAt,
        );
        if (!route || route.length < 2) return;
        const activeRoute = voyage.status === 'outbound' ? route : [...route].reverse();
        const tradePosition = getTradeShipPosition(voyage, route);
        if (!tradePosition) return;

        context.save();
        context.beginPath();
        context.setLineDash([5, 4]);
        context.strokeStyle = index === 0 ? 'rgba(255, 224, 138, 0.9)' : 'rgba(125, 220, 255, 0.85)';
        context.lineWidth = 2;
        for (let routeIndex = 1; routeIndex < activeRoute.length; routeIndex += 1) {
          const from = activeRoute[routeIndex - 1];
          const to = activeRoute[routeIndex];
          const fromX = getFromToAccountingForWrapAround(camera.x, from.x);
          const toX = getFromToAccountingForWrapAround(camera.x, to.x);
          const fromY = from.y - camera.y;
          const toY = to.y - camera.y;
          if (
            Math.abs(fromX) > width + 2 && Math.abs(toX) > width + 2 ||
            Math.abs(fromY) > height + 2 && Math.abs(toY) > height + 2
          ) continue;
          context.moveTo(fromX * TILE_SIZE, fromY * TILE_SIZE);
          context.lineTo(toX * TILE_SIZE, toY * TILE_SIZE);
        }
        context.stroke();

        const heading = getSeaRouteHeading(activeRoute, voyage.distanceTravelled ?? 0);
        const frameOffsets = [0, 2, 2, 2, 4, 6, 6, 6];
        const tradeCharacter = {
          position: () => tradePosition,
          frame: () => getStartFrame(tradeShip, true) + frameOffsets[heading],
          width: 2,
          height: 2,
        };
        const screenX = getFromToAccountingForWrapAround(camera.x, tradePosition.x) * TILE_SIZE;
        const screenY = (tradePosition.y - camera.y) * TILE_SIZE;
        drawCharacter(context, Assets.images('worldShips'), tradeCharacter, camera, 0);

        context.strokeStyle = index === 0 ? '#ffe08a' : '#7ddcff';
        context.lineWidth = 2;
        context.fillStyle = 'rgba(35, 27, 17, 0.9)';
        const labelY = screenY - 38 - (index % 3) * 48;
        context.fillRect(screenX - 5, labelY, 210, 45);
        context.strokeRect(screenX - 5, labelY, 210, 45);
        context.fillStyle = '#fff2c2';
        context.font = 'bold 12px sans-serif';
        const destinationName = getPortData(
          voyage.status === 'outbound' ? voyage.destinationPortId : voyage.originPortId,
        ).name;
        context.fillText(
          `${tradeShip.name} ${voyage.status === 'outbound' ? '前往' : '返航'} ${t(destinationName)} ${Math.floor((voyage.elapsedDays || 0) * 100)}%`,
          screenX,
          labelY + 16,
          200,
        );
        const shipDesign = shipData[tradeShip.id];
        const durabilityPercent = Math.round((tradeShip.durability / shipDesign.durability) * 100);
        context.font = '11px sans-serif';
        context.fillText(
          `航速 ${(voyage.speedFactor ?? 0).toFixed(1)} 風 ${compassArrows[voyage.windDirection ?? 0]}${voyage.windSpeed ?? 0} 洋流 ${compassArrows[voyage.currentDirection ?? 0]}${voyage.currentSpeed ?? 0} 船況 ${durabilityPercent}%`,
          screenX,
          labelY + 32,
          200,
        );
        context.restore();
      });

      if (tradeShipNumber === undefined) {
        drawCharacter(context, Assets.images('worldShips'), player, camera, PercentNextMove.get());
      }
    },
    characters: () => characters,
  };
};

export type World = ReturnType<typeof createWorld>;

export default createWorld;
