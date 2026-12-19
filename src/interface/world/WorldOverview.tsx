import { useEffect, useRef, useState } from 'react';

import Assets from '../../assets';
import { WORLD_MAP_COLUMNS } from '../../constants';
import { regularPorts } from '../../data/portData';
import { getRegionalPorts } from '../../game/world/portRouteNetwork';
import { shipData } from '../../data/shipData';
import state from '../../state/state';
import { getStartFrame } from '../../game/world/worldCharacters';
import type { Ship } from '../../game/world/fleets';
import { getPortData } from '../../game/port/portUtils';
import createMap from '../../map';
import {
  findSeaRoute,
  getPositionAtSeaRouteDistance,
  getSeaRouteLength,
} from '../../game/world/seaRoute';
import { t } from '../../i18n/zhHant';
import { getPassengerRouteDistance } from '../../state/passengerRoutes';
import { getRouteDemandHistoryMultiplier } from '../../state/transportSimulation';
import { getAISeaTravelDays } from '../../state/aiVoyagePhysics';
import { getFreightTransportQuote } from '../../state/freightTransport';
import { cancelPendingTradeShipDispatch, canSellTransportShip, getPendingTradeDispatches, getLastTradeDispatchError, getPassengerServiceQuote, purchaseTransportShip, sellTransportShip, setTradeBasePort, stageTradeShipDispatch } from '../../state/actionsPort';
import { getShipyardRequirements } from '../../data/shipyardRules';
import WorldNewsTicker from './WorldNewsTicker';
import QuarterControl from './QuarterControl';
import { SUBSIDIARY_CATALOG, getSubsidiaryAtPort, purchaseSubsidiary, sellSubsidiary } from '../../state/actionsSubsidiaries';

const WORLD_MAP_ROWS = 1080;
const TILE_SIZE = 32;
const PARCHMENT = { red: 226, green: 207, blue: 166 };
const regionalPorts = getRegionalPorts();

export default function WorldOverview() {
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const markerCanvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedPortId, setSelectedPortId] = useState<string | null>(null);
  const [selectedShipNumber, setSelectedShipNumber] = useState(0);
  const [activePanel, setActivePanel] = useState<'none' | 'routes' | 'ships' | 'subsidiaries' | 'company' | 'report'>('none');
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [selectedShipDesignId, setSelectedShipDesignId] = useState('6');
  const [shipyardMessage, setShipyardMessage] = useState('');
  const [subsidiaryType, setSubsidiaryType] = useState<'hotel' | 'passengerOffice' | 'freightWarehouse'>('hotel');
  const [subsidiaryMessage, setSubsidiaryMessage] = useState('');
  // On phones, open directly on the Northern Europe–Mediterranean trade area.
  const [zoom, setZoom] = useState(() => window.innerWidth <= 900 ? 2.2 : 1);
  const [, setRefresh] = useState(0);

  useEffect(() => {
    const closeWorldPanel = () => { setActivePanel('none'); setSelectedPortId(null); };
    window.addEventListener('close-world-panel', closeWorldPanel);
    return () => window.removeEventListener('close-world-panel', closeWorldPanel);
  }, []);

  useEffect(() => {
    const mapCanvas = mapCanvasRef.current;
    const markerCanvas = markerCanvasRef.current;
    if (!mapCanvas || !markerCanvas) return undefined;

    mapCanvas.width = WORLD_MAP_COLUMNS;
    mapCanvas.height = WORLD_MAP_ROWS;
    markerCanvas.width = WORLD_MAP_COLUMNS;
    markerCanvas.height = WORLD_MAP_ROWS;

    const mapContext = mapCanvas.getContext('2d');
    const markerContext = markerCanvas.getContext('2d');
    if (!mapContext || !markerContext) return undefined;

    const tilemap = Assets.data('worldTilemap');
    const tileset = Assets.images('worldTileset');
    const tileCount = Math.floor(tileset.width / TILE_SIZE);
    const reducedTileset = document.createElement('canvas');
    reducedTileset.width = tileCount;
    reducedTileset.height = 1;
    const reducedContext = reducedTileset.getContext('2d', { willReadFrequently: true });
    if (!reducedContext) return undefined;

    reducedContext.imageSmoothingEnabled = true;
    reducedContext.imageSmoothingQuality = 'high';
    for (let tile = 0; tile < tileCount; tile += 1) {
      reducedContext.drawImage(tileset, tile * TILE_SIZE, 0, TILE_SIZE, TILE_SIZE, tile, 0, 1, 1);
    }

    const reducedPixels = reducedContext.getImageData(0, 0, tileCount, 1).data;
    const overview = mapContext.createImageData(WORLD_MAP_COLUMNS, WORLD_MAP_ROWS);
    const overviewPixels = overview.data;
    const landMask = new Uint8Array(WORLD_MAP_COLUMNS * WORLD_MAP_ROWS);

    // Keep the original collision-tile coastline exact. Only the painted
    // surface changes: parchment sea, shaded land, shore ink and map texture.
    for (let index = 0; index < tilemap.length; index += 1) {
      const tile = tilemap[index] < tileCount ? tilemap[index] : 0;
      const sourcePixel = tile * 4;
      const alpha = reducedPixels[sourcePixel + 3] / 255;
      const red = reducedPixels[sourcePixel];
      const green = reducedPixels[sourcePixel + 1];
      const blue = reducedPixels[sourcePixel + 2];
      const isLand = alpha > 0.12 && green >= blue && green > red;
      landMask[index] = isLand ? 1 : 0;

      const x = index % WORLD_MAP_COLUMNS;
      const y = Math.floor(index / WORLD_MAP_COLUMNS);
      const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
      const variation = grain * 7;
      const target = index * 4;
      if (isLand) {
        overviewPixels[target] = 190 + variation;
        overviewPixels[target + 1] = 166 + variation;
        overviewPixels[target + 2] = 119 + variation * 0.65;
      } else {
        overviewPixels[target] = 218 + variation * 0.45;
        overviewPixels[target + 1] = 204 + variation * 0.45;
        overviewPixels[target + 2] = 170 + variation * 0.35;
      }
      overviewPixels[target + 3] = 255;
    }

    // Ink the exact shoreline and add subtle relief variation without moving
    // any city or altering the sea-route collision data.
    for (let y = 1; y < WORLD_MAP_ROWS - 1; y += 1) {
      for (let x = 1; x < WORLD_MAP_COLUMNS - 1; x += 1) {
        const index = y * WORLD_MAP_COLUMNS + x;
        if (!landMask[index]) continue;
        const coast = !landMask[index - 1] || !landMask[index + 1] ||
          !landMask[index - WORLD_MAP_COLUMNS] || !landMask[index + WORLD_MAP_COLUMNS];
        const target = index * 4;
        if (coast) {
          overviewPixels[target] = 137;
          overviewPixels[target + 1] = 105;
          overviewPixels[target + 2] = 65;
        } else {
          const relief = Math.sin(x * 0.035 + Math.sin(y * 0.021) * 2) +
            Math.cos(y * 0.047 - x * 0.013);
          const shade = Math.round(relief * 3);
          overviewPixels[target] = Math.max(0, Math.min(255, overviewPixels[target] + shade));
          overviewPixels[target + 1] = Math.max(0, Math.min(255, overviewPixels[target + 1] + shade));
        }
      }
    }

    mapContext.putImageData(overview, 0, 0);

    // Sparse engraved sea-current strokes give the parchment ocean texture.
    mapContext.save();
    mapContext.strokeStyle = 'rgba(120, 100, 67, 0.18)';
    mapContext.lineWidth = 0.7;
    for (let y = 16; y < WORLD_MAP_ROWS - 16; y += 28) {
      for (let x = 18; x < WORLD_MAP_COLUMNS - 18; x += 46) {
        const index = y * WORLD_MAP_COLUMNS + x;
        if (landMask[index] || landMask[index + 1] || landMask[index + WORLD_MAP_COLUMNS]) {
          continue;
        }
        mapContext.beginPath();
        mapContext.moveTo(x - 5, y);
        mapContext.quadraticCurveTo(x, y - 2, x + 5, y);
        mapContext.stroke();
      }
    }
    mapContext.restore();

    if (window.innerWidth <= 900) {
      // Center the enlarged original map on the cities included in this game.
      // Coordinates are measured in the source map's 2160x1080 tile space.
      window.requestAnimationFrame(() => {
        const viewport = mapViewportRef.current;
        if (!viewport) return;
        const mapWidth = Math.max(zoom * viewport.clientWidth, viewport.clientHeight * 2);
        const mapScale = mapWidth / WORLD_MAP_COLUMNS;
        viewport.scrollLeft = 1080 * mapScale - viewport.clientWidth / 2;
        viewport.scrollTop = 350 * mapScale - viewport.clientHeight / 2;
      });
    }

    const shipSprites = Assets.images('worldShips');
    const seaMap = createMap([0, 0]);
    const seaRouteCache = new Map<string, ReturnType<typeof findSeaRoute>>();
    const getCachedSeaRoute = (originPortId: string, destinationPortId: string) => {
      const key = `${originPortId}:${destinationPortId}`;
      if (!seaRouteCache.has(key)) {
        seaRouteCache.set(key, findSeaRoute(
          getPortData(originPortId).position,
          getPortData(destinationPortId).position,
          seaMap.tilemapRows,
          seaMap.seaCollisionAt,
        ));
      }
      return seaRouteCache.get(key);
    };

    const drawSeaRoute = (originPortId: string, destinationPortId: string, color: string, lineWidth: number) => {
      const route = getCachedSeaRoute(originPortId, destinationPortId);
      if (!route || route.length < 2) return;

      markerContext.save();
      markerContext.beginPath();
      markerContext.setLineDash([7, 5]);
      markerContext.strokeStyle = color;
      markerContext.lineWidth = lineWidth;
      route.forEach((point, index) => {
        if (index === 0) markerContext.moveTo(point.x, point.y);
        else markerContext.lineTo(point.x, point.y);
      });
      markerContext.stroke();
      markerContext.restore();
    };

    const drawMarkers = (blinkOn: boolean) => {
      markerContext.clearRect(0, 0, WORLD_MAP_COLUMNS, WORLD_MAP_ROWS);

      state.tradeVoyages.forEach((voyage) => {
        const ship = state.fleets['1'].ships[voyage.shipNumber];
        const isReturning = voyage.status === 'returning' || voyage.status === 'atDestination';
        const currentCityId = ship?.portId ?? (
          isReturning ? voyage.destinationPortId : voyage.originPortId
        );
        const targetCityId = isReturning ? companyHomePortId : voyage.destinationPortId;
        drawSeaRoute(
          currentCityId,
          targetCityId,
          'rgba(118, 76, 28, 0.9)',
          2.2,
        );
      });
      getPendingTradeDispatches().forEach((draft) => {
        drawSeaRoute(companyHomePortId, draft.destinationPortId, 'rgba(211, 151, 42, 0.98)', 3);
      });
      regionalPorts.forEach((regionalPort) => {
        const port = regularPorts[Number(regionalPort.id) - 1];
        if (!port) return;
        const isHomePort = regionalPort.id === (state.tradeBasePortId ?? '1');
        if (isHomePort) {
          markerContext.beginPath();
          markerContext.arc(port.position.x, port.position.y, 5.2, 0, Math.PI * 2);
          markerContext.strokeStyle = '#ffe27a';
          markerContext.lineWidth = 1.5;
          markerContext.shadowColor = '#fff0a6';
          markerContext.shadowBlur = 7;
          markerContext.stroke();
          markerContext.shadowBlur = 0;
        }
        markerContext.beginPath();
        markerContext.fillStyle = isHomePort
          ? '#ffe27a'
          : blinkOn ? '#ffef45' : '#d52b22';
        markerContext.strokeStyle = '#2c160d';
        markerContext.lineWidth = 0.85;
        markerContext.shadowColor = blinkOn ? '#fff36a' : '#ff5a36';
        markerContext.shadowBlur = blinkOn ? 5 : 2;
        markerContext.arc(
          port.position.x,
          port.position.y,
          isHomePort ? 2.8 : 2.1,
          0,
          Math.PI * 2,
        );
        markerContext.fill();
        markerContext.stroke();
        markerContext.shadowBlur = 0;
      });

      state.fleets['1'].ships.forEach((ship, shipIndex) => {
        if (state.tradeVoyages.some((voyage) => voyage.shipNumber === shipIndex)) return;
        const port = getPortData(ship.portId ?? '1');
        const frame = getStartFrame(ship, true);
        const offset = (shipIndex % 3) * 5;
        markerContext.drawImage(
          shipSprites,
          frame * 64,
          0,
          64,
          64,
          port.position.x - 9 + offset,
          port.position.y - 9 + offset,
          18,
          18,
        );
      });

      state.tradeVoyages.forEach((voyage, index) => {
        const ship = state.fleets['1'].ships[voyage.shipNumber];
        if (!ship) return;

        const isReturning = voyage.status === 'returning' || voyage.status === 'atDestination';
        const currentCityId = ship.portId ?? (
          isReturning ? voyage.destinationPortId : voyage.originPortId
        );
        const targetCityId = isReturning ? companyHomePortId : voyage.destinationPortId;
        const origin = getPortData(currentCityId);
        const destination = getPortData(targetCityId);
        const activeRoute = getCachedSeaRoute(currentCityId, targetCityId);
        const routeLength = activeRoute ? getSeaRouteLength(activeRoute) : 0;
        const travelDays = Math.max(1, voyage.travelDays);
        const daysRemaining = Math.max(0, voyage.daysRemaining ?? 0);
        const progress = daysRemaining > 0
          ? Math.max(0, Math.min(1, 1 - daysRemaining / travelDays))
          : 0;
        const position = activeRoute && activeRoute.length > 1
          ? getPositionAtSeaRouteDistance(activeRoute, routeLength * progress)
          : origin.position;

        markerContext.beginPath();
        markerContext.strokeStyle = index === 0 ? '#ffe08a' : '#7ddcff';
        markerContext.lineWidth = 4;
        markerContext.arc(
          destination.position.x,
          destination.position.y,
          12,
          0,
          Math.PI * 2,
        );
        markerContext.stroke();

        const frame = getStartFrame(ship, true);
        markerContext.drawImage(
          shipSprites,
          frame * 64,
          0,
          64,
          64,
          position.x - 12,
          position.y - 12,
          24,
          24,
        );
      });

      state.aiCompanies.forEach((company, companyIndex) => {
        company.fleetShipIds.forEach((shipId, shipIndex) => {
          if (company.fleetVoyages.some((voyage) => voyage.shipIndex === shipIndex)) return;
          const design = shipData[shipId];
          if (!design) return;
          const aiShip: Ship = {
            id: shipId,
            name: design.name,
            crew: 0,
            cargo: [],
            durability: design.durability,
          };
          const frame = getStartFrame(aiShip);
          const offset = (shipIndex % 3) * 4;
          const home = getPortData(company.homePortId).position;
          markerContext.drawImage(
            shipSprites,
            frame * 64,
            0,
            64,
            64,
            home.x - 7 + offset,
            home.y - 7 + offset,
            14,
            14,
          );
        });
        company.fleetVoyages.forEach((voyage) => {
          const design = shipData[voyage.shipId];
          if (!design) return;

          const origin = getPortData(company.homePortId);
          const destination = getPortData(voyage.destinationPortId);
          const end = voyage.status === 'outbound' ? destination.position : origin.position;
          const baseRoute = getCachedSeaRoute(company.homePortId, voyage.destinationPortId);
          const activeRoute = baseRoute && voyage.status === 'returning'
            ? [...baseRoute].reverse()
            : baseRoute;
          const routeLength = activeRoute ? getSeaRouteLength(activeRoute) : 0;
          const remainingDays = Math.max(0, voyage.remainingDays);
          const progress = remainingDays > 0
            ? Math.max(0, Math.min(1, 1 - remainingDays / Math.max(1, voyage.returnDays)))
            : 0;
          const currentPosition = activeRoute && activeRoute.length > 1
            ? getPositionAtSeaRouteDistance(activeRoute, routeLength * progress)
            : (voyage.status === 'outbound' ? origin.position : destination.position);
          const currentX = currentPosition.x;
          const currentY = currentPosition.y;

          markerContext.beginPath();
          markerContext.strokeStyle = companyIndex % 2 === 0 ? '#9a542b' : '#526d78';
          markerContext.lineWidth = 2;
          markerContext.arc(end.x, end.y, 7, 0, Math.PI * 2);
          markerContext.stroke();

          const aiShip: Ship = {
            id: voyage.shipId,
            name: design.name,
            crew: 0,
            cargo: [],
            durability: design.durability,
          };
          const frame = getStartFrame(aiShip);
          markerContext.drawImage(
            shipSprites,
            frame * 64,
            0,
            64,
            64,
            currentX - 9,
            currentY - 9,
            18,
            18,
          );
        });
      });

      // Draw the player's headquarters marker last so docked ships cannot hide it.
      const homePortPosition = getPortData(companyHomePortId).position;
      markerContext.beginPath();
      markerContext.arc(homePortPosition.x, homePortPosition.y, 7, 0, Math.PI * 2);
      markerContext.strokeStyle = '#ffe27a';
      markerContext.lineWidth = 2;
      markerContext.shadowColor = '#fff0a6';
      markerContext.shadowBlur = 8;
      markerContext.stroke();
      markerContext.shadowBlur = 0;

    };

    let blinkOn = true;
    drawMarkers(blinkOn);
    const interval = window.setInterval(() => {
      blinkOn = !blinkOn;
      drawMarkers(blinkOn);
      setRefresh((value) => value + 1);
    }, 500);
    return () => window.clearInterval(interval);
  }, []);

  const selectedPort = selectedPortId ? regularPorts[Number(selectedPortId) - 1] : undefined;
  const activePortId = selectedPortId ?? '1';
  const selectedShip = state.fleets['1'].ships[selectedShipNumber];
  const selectedShipVoyage = state.tradeVoyages.find((voyage) => voyage.shipNumber === selectedShipNumber);
  const companyHomePortId = state.tradeBasePortId ?? '1';
  const selectedShipReady = Boolean(
    selectedShip &&
    (!selectedShipVoyage || selectedShipVoyage.status === 'atDestination' || (
      (selectedShipVoyage.daysRemaining ?? 0) === 0 &&
      selectedShipVoyage.elapsedDays === 0 &&
      (selectedShip.portId ?? companyHomePortId) === companyHomePortId
    )),
  );
  const selectedShipPending = getPendingTradeDispatches().find(
    (item) => item.shipNumber === selectedShipNumber,
  );
  const hasShipsAtSea = state.tradeVoyages.some((voyage) =>
    voyage.daysRemaining !== undefined
      ? voyage.daysRemaining > 0
      : voyage.status !== 'atDestination' &&
        voyage.elapsedDays > 0 &&
        voyage.elapsedDays < voyage.travelDays,
  );
  const shipsDockedAtCompanyBase = state.fleets['1'].ships.every(
    (ship) => (ship.portId ?? companyHomePortId) === companyHomePortId,
  );
  const canChangeCompanyBase = !hasShipsAtSea && shipsDockedAtCompanyBase;
  const selectedShipDesign = shipData[selectedShipDesignId];
  const shipManagementPortId = selectedPortId ?? companyHomePortId;
  const shipManagementPort = regularPorts[Number(shipManagementPortId) - 1];
  const selectedShipRequirements = getShipyardRequirements(selectedShipDesignId);
  const canPurchaseSelectedShip = Boolean(selectedPort && selectedShipDesign &&
    selectedPort.industry >= selectedShipRequirements.industry &&
    selectedPort.economy >= selectedShipRequirements.economy &&
    state.gold >= selectedShipDesign.basePrice);
  const activeOriginPortId = companyHomePortId;
  const routeLength = activePortId === activeOriginPortId
    ? 0
    : getPassengerRouteDistance(activeOriginPortId, activePortId) ?? 0;
  const estimatedTravelDays = selectedShip
    ? getAISeaTravelDays(routeLength, selectedShip.id)
    : 0;
  // Use the same event-aware, ship-capacity-aware quote as the dispatch
  // action so the map preview never promises more passengers than the vessel
  // can actually accept.
  const passengerQuote = routeLength > 0
    ? getPassengerServiceQuote(selectedShipNumber, activePortId)
    : null;
  const passengerFare = passengerQuote ?? undefined;
  const outboundFreight = routeLength > 0
    ? getFreightTransportQuote({
        originPortId: activeOriginPortId,
        destinationPortId: activePortId,
        routeLength,
        shipId: selectedShip?.id ?? '1',
      })
    : undefined;
  const returnFreight = routeLength > 0
    ? getFreightTransportQuote({
        originPortId: activePortId,
        destinationPortId: activeOriginPortId,
        routeLength,
        shipId: selectedShip?.id ?? '1',
      })
    : undefined;
  const currentQuarter = Math.floor(state.timePassed / (90 * 1440)) + 1;
  const outboundDemandMultiplier = routeLength > 0
    ? getRouteDemandHistoryMultiplier(
        state.routeDemandHistory,
        `${activeOriginPortId}:${activePortId}`,
        currentQuarter,
      )
    : 1;
  const returnDemandMultiplier = routeLength > 0
    ? getRouteDemandHistoryMultiplier(
        state.routeDemandHistory,
        `${activePortId}:${activeOriginPortId}`,
        currentQuarter,
      )
    : 1;
  const adjustedPassengerDemand = Math.round((passengerQuote?.demand ?? 0) * outboundDemandMultiplier);
  const adjustedPassengerSeats = Math.min(
    adjustedPassengerDemand,
    passengerQuote?.availableBerths ?? 0,
  );
  const adjustedOutboundFreight = Math.round(
    (outboundFreight?.demandUnits ?? 0) * outboundDemandMultiplier,
  );
  const adjustedReturnFreight = Math.round(
    (returnFreight?.demandUnits ?? 0) * returnDemandMultiplier,
  );

  return (
    <div className="absolute inset-0 z-40 overflow-hidden bg-[#ead7a5] text-[#34271d]">
      <div className="mobile-world-menu absolute left-2 top-3 z-40 flex items-start gap-1 pointer-events-auto">
        <button type="button" className="border-2 border-[#6b4b2b] bg-[#f4e8c5] px-4 py-2 text-sm font-bold text-[#34271d] shadow-xl"
          onClick={() => { window.dispatchEvent(new Event('close-mobile-panels')); setSelectedPortId(null); setActivePanel(activePanel === 'routes' ? 'none' : 'routes'); }}>航線管理</button>
        <button type="button" className="ml-1 border-2 border-[#344b5c] bg-[#263b4c] px-4 py-2 text-sm font-bold text-[#fff4d8] shadow-xl"
          onClick={() => { window.dispatchEvent(new Event('close-mobile-panels')); setSelectedPortId(null); setActivePanel(activePanel === 'ships' ? 'none' : 'ships'); }}>船隻管理</button>
        <button type="button" className="ml-1 border-2 border-[#344b5c] bg-[#344b3d] px-4 py-2 text-sm font-bold text-[#fff4d8] shadow-xl"
          onClick={() => { window.dispatchEvent(new Event('close-mobile-panels')); setSelectedPortId(null); setActivePanel(activePanel === 'subsidiaries' ? 'none' : 'subsidiaries'); }}>子公司</button>
        <button type="button" className="ml-1 border-2 border-[#344b5c] bg-[#4b3d56] px-4 py-2 text-sm font-bold text-[#fff4d8] shadow-xl"
          onClick={() => { window.dispatchEvent(new Event('close-mobile-panels')); setSelectedPortId(null); setActivePanel(activePanel === 'company' ? 'none' : 'company'); }}>公司情報</button>
        <button type="button" className="ml-1 border-2 border-[#344b5c] bg-[#72552f] px-4 py-2 text-sm font-bold text-[#fff4d8] shadow-xl"
          onClick={() => { window.dispatchEvent(new Event('close-mobile-panels')); setSelectedPortId(null); setActivePanel(activePanel === 'report' ? 'none' : 'report'); }}>季度報告</button>
        <QuarterControl />
      </div>
      <div className="mobile-world-header absolute right-3 top-3 z-30 flex items-center gap-2 pointer-events-none [&>*]:pointer-events-auto">
        <div className="flex items-center gap-2 rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/95 p-2 text-[#fff4d8] shadow-xl">
          <button type="button" className="border-2 border-[#6b4b2b] bg-[#f4e8c5] px-3 py-2 font-bold" onClick={() => setZoom((value) => Math.max(1, value - 1))}>−</button>
          <span className="text-xs font-bold">{zoom}x</span>
          <button type="button" className="border-2 border-[#6b4b2b] bg-[#f4e8c5] px-3 py-2 font-bold" onClick={() => setZoom((value) => Math.min(4, value + 1))}>＋</button>
        </div>
      </div>
      {activePanel === 'routes' && (
        <div className="pointer-events-none absolute left-2 top-14 z-50 w-[min(92vw,360px)] max-h-[76vh] overflow-y-auto">
          <section className="pointer-events-auto rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/[0.97] p-3 text-sm text-[#fff4d8] shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <strong className="text-base">航線管理｜本季預定安排</strong>
              <button type="button" className="border border-[#d8bd83] px-2 py-1" onClick={() => { setActivePanel('none'); setSelectedPortId(null); }}>關閉</button>
            </div>
            <label className="flex flex-col gap-1 text-xs">
              目的城市
              <select className="border border-[#8a7048] bg-[#fff9e9] p-2 text-[#34271d]" value={selectedPortId ?? ''}
                onChange={(event) => setSelectedPortId(event.target.value || null)}>
                <option value="">請選擇目的城市</option>
                {regionalPorts.map((port) => <option key={port.id} value={port.id}>{t(getPortData(port.id).name)}</option>)}
              </select>
            </label>
            <label className="mt-3 flex flex-col gap-1 text-xs">
              商會船隻
              <select className="border border-[#8a7048] bg-[#fff9e9] p-2 text-[#34271d]" value={selectedShipNumber}
                onChange={(event) => setSelectedShipNumber(Number(event.target.value))}>
                {state.fleets['1'].ships.map((ship, index) => {
                  const voyage = state.tradeVoyages.find((item) => item.shipNumber === index);
                  const pending = getPendingTradeDispatches().find((item) => item.shipNumber === index);
                  const status = pending ? `預定：${t(getPortData(pending.destinationPortId).name)}`
                    : voyage?.status === 'atDestination' ? '已抵達／可重新安排'
                    : voyage && (voyage.daysRemaining ?? 0) > 0 ? '航行中' : '可安排';
                  return <option key={index} value={index}>{ship.name}｜{status}</option>;
                })}
              </select>
            </label>
            {selectedPortId && (
              <div className="mt-2 rounded border border-[#8d754b] bg-[#314355] p-2 text-xs">
                {t(getPortData(companyHomePortId).name)} → {t(getPortData(selectedPortId).name)}
                <div className="mt-1">海路距離：{Math.round((getPassengerRouteDistance(companyHomePortId, selectedPortId) ?? 0) * 10).toLocaleString()} 海里</div>
              </div>
            )}
            <button type="button" disabled={!selectedPortId || !selectedShipReady || selectedPortId === companyHomePortId}
              className="mt-3 w-full border-2 border-[#6b4b2b] bg-[#d9bd80] px-3 py-2 font-bold text-[#34271d] disabled:opacity-40"
              onClick={() => {
                const ok = selectedPortId ? stageTradeShipDispatch(selectedShipNumber, selectedPortId) : false;
                setDispatchMessage(ok ? '已加入本季預定航線；尚未正式派遣，可在結算前修改。' : getLastTradeDispatchError());
                setRefresh((value) => value + 1);
              }}>
              {selectedShipPending ? '更新預定目的地' : '加入本季派遣安排'}
            </button>
            {selectedShipPending && (
              <button type="button" className="mt-2 w-full border border-[#d8bd83] px-3 py-2 text-xs"
                onClick={() => {
                  cancelPendingTradeShipDispatch(selectedShipNumber);
                  setDispatchMessage('已取消這艘船本季尚未確認的派遣安排。');
                  setRefresh((value) => value + 1);
                }}>取消這艘船的預定安排</button>
            )}
            {dispatchMessage && <div className="mt-2 text-xs text-[#f4d48e]" role="status">{dispatchMessage}</div>}
            <div className="mt-3 border-t border-[#8d754b] pt-2">
              <div className="mb-1 font-bold">待確認派遣</div>
              {getPendingTradeDispatches().length ? getPendingTradeDispatches().map((draft) => (
                <div key={draft.shipNumber} className="flex justify-between gap-2 border-b border-[#8d754b] py-1 text-xs">
                  <span>{state.fleets['1'].ships[draft.shipNumber]?.name ?? `船隻 ${draft.shipNumber + 1}`}</span>
                  <span>→ {t(getPortData(draft.destinationPortId).name)}</span>
                </div>
              )) : <div className="text-xs text-[#d7c7a4]">目前沒有尚未確認的派遣。</div>}
              <div className="mt-2 text-[11px] text-[#d7c7a4]">金色虛線代表本季預定航線。只有按下「結束本季」後才會正式進入結算。</div>
            </div>
          </section>
        </div>
      )}
      {activePanel === 'ships' && (
        <div className="pointer-events-none absolute left-2 top-14 z-50 w-[min(94vw,390px)] max-h-[78vh] overflow-y-auto">
          <section className="pointer-events-auto rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/[0.98] p-3 text-sm text-[#fff4d8] shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <strong className="text-base">船隻管理｜船隊與造船</strong>
              <button type="button" className="border border-[#d8bd83] px-2 py-1" onClick={() => { setActivePanel('none'); setSelectedPortId(null); }}>關閉</button>
            </div>
            <div className="mb-2 flex items-center justify-between rounded border border-[#8d754b] bg-[#314355] p-2 text-xs">
              <span>公司資金</span><strong>{state.gold.toLocaleString()} 金幣</strong>
              <span>船隊 {state.fleets['1'].ships.length} 艘</span>
            </div>
            <div className="space-y-2">
              {state.fleets['1'].ships.map((ship, index) => {
                const design = shipData[ship.id];
                const voyage = state.tradeVoyages.find((item) => item.shipNumber === index);
                const pending = getPendingTradeDispatches().some((item) => item.shipNumber === index);
                const atSea = Boolean(voyage && voyage.status !== 'atDestination' && (voyage.daysRemaining ?? 0) > 0);
                const portName = t(getPortData(ship.portId ?? companyHomePortId).name);
                return (
                  <div key={index} className="rounded border border-[#8d754b] bg-[#314355] p-2">
                    <div className="flex items-center justify-between gap-2">
                      <strong>{ship.name}</strong>
                      <span className="text-[11px] text-[#e5ce9e]">{atSea ? '航行中' : pending ? '本季預定派遣' : voyage?.status === 'atDestination' ? '目的港停泊' : '停泊中'}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#d7c7a4]">船型：{t(design?.name ?? ship.id)}　位置：{portName}</div>
                    {design && (
                      <div className="mt-2 grid grid-cols-3 gap-1 text-[11px]">
                        <span>耐久 {ship.durability}/{design.durability}</span>
                        <span>速度 {design.power}</span>
                        <span>容量 {design.capacity}</span>
                        <span>武器 {design.usedGuns}</span>
                        <span>船員 {ship.crew}</span>
                        <span>操帆 {design.tacking}</span>
                      </div>
                    )}
                    <button type="button" disabled={!canSellTransportShip(index)}
                      className="mt-2 w-full border border-[#d8bd83] px-2 py-1.5 text-xs font-bold disabled:opacity-35"
                      onClick={() => {
                        const sold = sellTransportShip(index);
                        setShipyardMessage(sold ? '已出售「' + ship.name + '」，款項已入帳。' : '此船必須在公司總部、無航程、無貨物且未加入編隊時才能出售。');
                        setRefresh((value) => value + 1);
                      }}>
                      出售此船（依耐久度計價）
                    </button>
                  </div>
                );
              })}
              {!state.fleets['1'].ships.length && <div className="text-xs text-[#d7c7a4]">目前沒有船隻。</div>}
            </div>
            <div className="mt-3 border-t border-[#8d754b] pt-3">
              <strong>購買新船</strong>
              <div className="mt-1 text-[11px] text-[#d7c7a4]">造船港：{shipManagementPort ? t(shipManagementPort.name) : '未選擇'}（地圖選取城市可更換）</div>
              <select className="mt-2 w-full border border-[#8a7048] bg-[#fff9e9] p-2 text-xs text-[#34271d]"
                value={selectedShipDesignId} onChange={(event) => setSelectedShipDesignId(event.target.value)}>
                {Object.entries(shipData).map(([id, design]) => (
                  <option key={id} value={id}>{t(design.name)}｜{design.basePrice.toLocaleString()} 金幣｜容量 {design.capacity}</option>
                ))}
              </select>
              {selectedShipDesign && (
                <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
                  <span>價格：{selectedShipDesign.basePrice.toLocaleString()}</span>
                  <span>耐久：{selectedShipDesign.durability}</span>
                  <span>速度：{selectedShipDesign.power}</span>
                  <span>容量：{selectedShipDesign.capacity}</span>
                  <span>武器：{selectedShipDesign.maximumGuns}</span>
                  <span>最低船員：{selectedShipDesign.minimumCrew}</span>
                </div>
              )}
              <button type="button" disabled={!selectedShipDesign || !shipManagementPort || state.gold < (selectedShipDesign?.basePrice ?? Infinity)}
                className="mt-2 w-full border-2 border-[#6b4b2b] bg-[#d9bd80] px-3 py-2 text-xs font-bold text-[#34271d] disabled:opacity-40"
                onClick={() => {
                  const bought = purchaseTransportShip(selectedShipDesignId, shipManagementPortId);
                  setShipyardMessage(bought ? '新船已加入船隊，並停泊於造船港。' : '資金不足，或該港口的工業／商業條件未達造船要求。');
                  setRefresh((value) => value + 1);
                }}>
                購買船隻
              </button>
              {shipyardMessage && <div className="mt-2 text-xs text-[#f4d48e]" role="status">{shipyardMessage}</div>}
              <div className="mt-2 text-[10px] text-[#d7c7a4]">出售價格＝船型原價 × 50% × 剩餘耐久比例。航行中、離開總部、載有貨物或編隊中的船隻不可出售。</div>
            </div>
          </section>
        </div>
      )}
      {activePanel === 'company' && (
        <div className="pointer-events-none absolute left-2 top-14 z-50 w-[min(94vw,390px)] max-h-[78vh] overflow-y-auto">
          <section className="pointer-events-auto rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/[0.98] p-3 text-sm text-[#fff4d8] shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <strong className="text-base">公司情報｜營運總覽</strong>
              <button type="button" className="border border-[#d8bd83] px-2 py-1" onClick={() => { setActivePanel('none'); setSelectedPortId(null); }}>關閉</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-[#8d754b] bg-[#314355] p-2"><div className="text-[11px] text-[#d7c7a4]">公司資金</div><strong className="text-lg">{state.gold.toLocaleString()}</strong><div className="text-[10px]">金幣</div></div>
              <div className="rounded border border-[#8d754b] bg-[#314355] p-2"><div className="text-[11px] text-[#d7c7a4]">公司總部</div><strong>{t(getPortData(companyHomePortId).name)}</strong><div className="text-[10px]">票價距離計算基準</div></div>
              <div className="rounded border border-[#8d754b] bg-[#314355] p-2"><div className="text-[11px] text-[#d7c7a4]">船隊規模</div><strong className="text-lg">{state.fleets['1'].ships.length}</strong><div className="text-[10px]">艘船</div></div>
              <div className="rounded border border-[#8d754b] bg-[#314355] p-2"><div className="text-[11px] text-[#d7c7a4]">航行中</div><strong className="text-lg">{state.tradeVoyages.filter((voyage) => (voyage.daysRemaining ?? 0) > 0).length}</strong><div className="text-[10px]">艘船</div></div>
            </div>
            <div className="mt-3 rounded border border-[#8d754b] bg-[#314355] p-2">
              <strong>本季營運</strong>
              {state.quarterlyTradeReports[0] ? (
                <div className="mt-2 grid grid-cols-2 gap-1 text-xs">
                  <span>收入：{state.quarterlyTradeReports[0].revenue.toLocaleString()}</span>
                  <span>損益：{state.quarterlyTradeReports[0].profit.toLocaleString()}</span>
                  <span>航次：{state.quarterlyTradeReports[0].completedVoyages}</span>
                  <span>旅客：{state.quarterlyTradeReports[0].passengerCount}</span>
                  <span>貨運：{state.quarterlyTradeReports[0].freightUnits}</span>
                  <span>子公司維護：{(state.quarterlyTradeReports[0].subsidiaryCost ?? 0).toLocaleString()}</span>
                </div>
              ) : <div className="mt-1 text-xs text-[#d7c7a4]">尚未完成第一季結算。</div>}
            </div>
            <div className="mt-3 rounded border border-[#8d754b] bg-[#314355] p-2">
              <strong>公司資產</strong>
              <div className="mt-2 grid grid-cols-2 gap-1 text-xs">
                <span>子公司：{state.subsidiaries.length} 間</span>
                <span>本季預定航線：{getPendingTradeDispatches().length} 條</span>
                <span>目前航程：{state.tradeVoyages.length} 筆</span>
                <span>已完成紀錄：{state.tradeReports.length} 筆</span>
              </div>
            </div>
            <div className="mt-3 rounded border border-[#8d754b] bg-[#314355] p-2">
              <strong>競爭商會</strong>
              <div className="mt-2 space-y-2">
                {state.aiCompanies.map((company) => (
                  <div key={company.id} className="flex items-center justify-between gap-2 border-b border-[#8d754b] pb-1 text-xs">
                    <span>{company.name}</span>
                    <span className="text-right">資金 {company.cash.toLocaleString()}<br/>累計損益 {company.totalProfit.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
      {activePanel === 'report' && (
        <div className="pointer-events-none absolute left-2 top-14 z-50 w-[min(94vw,420px)] max-h-[78vh] overflow-y-auto">
          <section className="pointer-events-auto rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/[0.98] p-3 text-sm text-[#fff4d8] shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <strong className="text-base">季度報告｜公司營運紀錄</strong>
              <button type="button" className="border border-[#d8bd83] px-2 py-1" onClick={() => { setActivePanel('none'); setSelectedPortId(null); }}>關閉</button>
            </div>
            {state.quarterlyTradeReports.length > 0 ? (
              <div className="space-y-3">
                {state.quarterlyTradeReports.map((report) => (
                  <article key={report.quarter} className="rounded border border-[#8d754b] bg-[#314355] p-2">
                    <div className="flex items-center justify-between gap-2">
                      <strong>第 {report.quarter} 季</strong>
                      <span className={report.profit >= 0 ? 'text-[#b8dfad]' : 'text-[#ffb2a5]'}>{report.profit >= 0 ? '盈利' : '虧損'} {Math.abs(report.profit).toLocaleString()} 金幣</span>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <span>營運收入：{report.revenue.toLocaleString()}</span>
                      <span>航運成本：{report.purchaseCost.toLocaleString()}</span>
                      <span>購船支出：{report.fleetPurchaseCost.toLocaleString()}</span>
                      <span>子公司維護：{report.subsidiaryCost.toLocaleString()}</span>
                      <span>完成航次：{report.completedVoyages}</span>
                      <span>季末航行中：{report.shipsAtSea} 艘</span>
                      <span>旅客運送：{report.passengerCount} 人</span>
                      <span>旅客收入：{report.passengerRevenue.toLocaleString()}</span>
                      <span>貨運量：{report.freightUnits} 單位</span>
                      <span>事件損失：{report.eventLoss.toLocaleString()}</span>
                      <span>旅客在途：{report.passengersInTransit} 人</span>
                      <span>貨物在途：{report.freightInTransit} 單位</span>
                    </div>
                    {report.worldNews.length > 0 && (
                      <div className="mt-2 border-t border-[#8d754b] pt-2">
                        <strong className="text-xs">本季世界快報</strong>
                        <div className="mt-1 space-y-1">
                          {report.worldNews.map((news) => (
                            <div key={news.id} className="text-xs text-[#e5ce9e]">
                              <span className="font-bold">{news.headline}</span>
                              <span className="block text-[#d7c7a4]">{news.detail}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded border border-[#8d754b] bg-[#314355] p-3 text-xs text-[#d7c7a4]">
                尚無季度報告。完成第一季結算後，這裡會保存每季收入、成本、損益、客貨運成果及世界事件。
              </div>
            )}
          </section>
        </div>
      )}
      {activePanel === 'subsidiaries' && (
        <div className="pointer-events-none absolute left-2 top-14 z-50 w-[min(94vw,390px)] max-h-[78vh] overflow-y-auto">
          <section className="pointer-events-auto rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/[0.98] p-3 text-sm text-[#fff4d8] shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <strong className="text-base">子公司管理｜城市營運據點</strong>
              <button type="button" className="border border-[#d8bd83] px-2 py-1" onClick={() => { setActivePanel('none'); setSelectedPortId(null); }}>關閉</button>
            </div>
            <div className="mb-3 rounded border border-[#8d754b] bg-[#314355] p-2 text-xs">
              <div className="flex justify-between"><span>公司資金</span><strong>{state.gold.toLocaleString()} 金幣</strong></div>
              <div className="mt-1 flex justify-between"><span>子公司數量</span><strong>{state.subsidiaries.length} 間</strong></div>
              <div className="mt-1 flex justify-between"><span>每季固定維護費</span><strong>{state.subsidiaries.reduce((sum, asset) => sum + asset.quarterlyCost, 0).toLocaleString()} 金幣</strong></div>
            </div>
            <strong>設立新據點</strong>
            <label className="mt-2 block text-xs text-[#d7c7a4]">設立城市</label>
            <select className="mt-1 w-full border border-[#8a7048] bg-[#fff9e9] p-2 text-xs text-[#34271d]"
              value={activePortId} onChange={(event) => setSelectedPortId(event.target.value)}>
              {regionalPorts.map((port) => <option key={port.id} value={port.id}>{t(regularPorts[Number(port.id) - 1]?.name ?? port.id)}</option>)}
            </select>
            <label className="mt-2 block text-xs text-[#d7c7a4]">子公司類型</label>
            <select className="mt-1 w-full border border-[#8a7048] bg-[#fff9e9] p-2 text-xs text-[#34271d]"
              value={subsidiaryType} onChange={(event) => setSubsidiaryType(event.target.value as 'hotel' | 'passengerOffice' | 'freightWarehouse')}>
              {Object.entries(SUBSIDIARY_CATALOG).map(([type, offer]) => (
                <option key={type} value={type}>{offer.name}｜{offer.purchasePrice.toLocaleString()} 金幣</option>
              ))}
            </select>
            <div className="mt-2 rounded border border-[#8d754b] bg-[#314355] p-2 text-xs">
              <div>{SUBSIDIARY_CATALOG[subsidiaryType].description}</div>
              <div className="mt-1 text-[#e5ce9e]">每季維護費：{SUBSIDIARY_CATALOG[subsidiaryType].quarterlyCost.toLocaleString()} 金幣</div>
            </div>
            <button type="button" disabled={state.gold < SUBSIDIARY_CATALOG[subsidiaryType].purchasePrice || Boolean(getSubsidiaryAtPort(activePortId, subsidiaryType))}
              className="mt-2 w-full border-2 border-[#6b4b2b] bg-[#d9bd80] px-3 py-2 text-xs font-bold text-[#34271d] disabled:opacity-40"
              onClick={() => {
                const bought = purchaseSubsidiary(activePortId, subsidiaryType);
                setSubsidiaryMessage(bought ? '已設立' + SUBSIDIARY_CATALOG[subsidiaryType].name + '，營運效益將套用到後續航線結算。' : '設立失敗：資金不足或該城市已有同類據點。');
                setRefresh((value) => value + 1);
              }}>設立子公司</button>
            {subsidiaryMessage && <div className="mt-2 text-xs text-[#f4d48e]" role="status">{subsidiaryMessage}</div>}
            <div className="mt-3 border-t border-[#8d754b] pt-3">
              <strong>現有子公司</strong>
              <div className="mt-2 space-y-2">
                {state.subsidiaries.map((asset) => {
                  const offer = SUBSIDIARY_CATALOG[asset.type];
                  const city = regularPorts[Number(asset.portId) - 1];
                  return (
                    <div key={asset.id} className="rounded border border-[#8d754b] bg-[#314355] p-2">
                      <div className="flex items-center justify-between gap-2"><strong>{offer.name}</strong><span className="text-[11px] text-[#e5ce9e]">{city ? t(city.name) : asset.portId}</span></div>
                      <div className="mt-1 text-[11px] text-[#d7c7a4]">{offer.description}</div>
                      <div className="mt-1 text-[11px]">每季維護費：{asset.quarterlyCost.toLocaleString()} 金幣｜出售可回收：{Math.round(asset.purchasePrice * 0.6).toLocaleString()} 金幣</div>
                      <button type="button" className="mt-2 w-full border border-[#d8bd83] px-2 py-1.5 text-xs font-bold"
                        onClick={() => {
                          const sold = sellSubsidiary(asset.id);
                          setSubsidiaryMessage(sold ? '已出售子公司，回收款項已入帳。' : '出售失敗。');
                          setRefresh((value) => value + 1);
                        }}>出售子公司（原價 60%）</button>
                    </div>
                  );
                })}
                {!state.subsidiaries.length && <div className="text-xs text-[#d7c7a4]">尚未設立任何子公司。</div>}
              </div>
            </div>
          </section>
        </div>
      )}
      <div className="absolute bottom-0 left-0 right-0 z-30 pointer-events-none"><WorldNewsTicker /></div>
      <div ref={mapViewportRef} className="absolute inset-0 z-0 overflow-auto bg-[#ead7a5]">
        <div className="relative mx-auto" style={{ width: `max(${zoom * 100}%, 200vh)` }}>
        <canvas
          ref={mapCanvasRef}
          className="block h-auto w-full"
          aria-label="原版世界地圖"
        />
        <canvas
          ref={markerCanvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        />
        {regionalPorts.map((regionalPort) => {
          const portId = regionalPort.id;
          const port = regularPorts[Number(portId) - 1];
          if (!port) return null;
          const isSelected = portId === selectedPortId;
          return (
            <button
              type="button"
              key={portId}
              aria-label={`選擇港口：${t(port.name)}`}
              title={t(port.name)}
              onClick={(event) => {
                // Dense port clusters can have overlapping touch targets.
                // Resolve the tap against the nearest real port coordinate,
                // rather than whichever invisible button happens to be on top.
                const mapCanvas = mapCanvasRef.current;
                const bounds = mapCanvas?.getBoundingClientRect();
                if (!bounds || bounds.width <= 0 || bounds.height <= 0) {
                  setSelectedPortId(portId);
                  return;
                }
                const tapX = ((event.clientX - bounds.left) / bounds.width) * WORLD_MAP_COLUMNS;
                const tapY = ((event.clientY - bounds.top) / bounds.height) * WORLD_MAP_ROWS;
                let nearestPortId = portId;
                let nearestDistance = Number.POSITIVE_INFINITY;
                regionalPorts.forEach((candidate) => {
                  const candidatePort = regularPorts[Number(candidate.id) - 1];
                  if (!candidatePort) return;
                  const dx = (candidatePort.position.x - tapX) * (bounds.width / WORLD_MAP_COLUMNS);
                  const dy = (candidatePort.position.y - tapY) * (bounds.height / WORLD_MAP_ROWS);
                  const distance = Math.hypot(dx, dy);
                  if (distance < nearestDistance) {
                    nearestDistance = distance;
                    nearestPortId = candidate.id;
                  }
                });
                setSelectedPortId(nearestDistance <= 24 ? nearestPortId : portId);
              }}
              className={`absolute z-10 h-[18px] w-[18px] touch-manipulation -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-800 ${isSelected ? 'ring-2 ring-red-800' : ''}`}
              style={{ left: `${(port.position.x / WORLD_MAP_COLUMNS) * 100}%`, top: `${(port.position.y / WORLD_MAP_ROWS) * 100}%` }}
            />
          );
        })}
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-9 left-2 z-30 flex max-h-[48vh] max-w-[min(48vw,390px)] flex-col items-start gap-2 overflow-y-auto">
      {selectedPort && (
        <div className="pointer-events-auto max-h-[34vh] w-full overflow-y-auto rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/95 p-3 text-sm text-[#fff4d8] shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-base">{t(selectedPort.name)}｜城市運輸資料</strong>
            <span>現金：{state.gold.toLocaleString()} 金幣</span>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
            <span>商業度：{selectedPort.economy}/1000</span>
            <span>工業度：{selectedPort.industry}/1000</span>
          </div>
          {activePortId === activeOriginPortId ? (
            <div className="mt-2">{t(getPortData(activeOriginPortId).name)} 是這艘船目前所在港口。選擇目的城市可查看海路距離與客貨運需求。</div>
          ) : routeLength > 0 ? (
            <>
              <div className="mt-2 font-bold">{t(getPortData(activeOriginPortId).name)} → {t(selectedPort.name)} 運輸參考</div>
              <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
                <span>海路距離：{Math.round(routeLength * 10).toLocaleString()} 海里</span>
                <span>預估航行時間：{estimatedTravelDays} 天（單程）</span>
                <span>旅客需求：{adjustedPassengerDemand} 人（本船可載 {adjustedPassengerSeats} 人）</span>
                <span>客運票價：{passengerFare?.farePerPassenger ?? 0} 金幣／人</span>
                <span>事件需求倍率：{(passengerQuote?.demandMultiplier ?? 1).toFixed(2)} 倍</span>
                <span>去程貨運需求：{adjustedOutboundFreight} 單位</span>
                <span>回程貨運需求：{adjustedReturnFreight} 單位</span>
                <span>去程市場需求：{Math.round(outboundDemandMultiplier * 100)}%</span>
                <span>回程市場需求：{Math.round(returnDemandMultiplier * 100)}%</span>
                <span>參考船型：{selectedShip ? t(shipData[selectedShip.id]?.name ?? selectedShip.id) : '—'}</span>
              </div>
            </>
          ) : (
            <div className="mt-2 text-red-800">此城市目前沒有可用的區域海路資料。</div>
          )}
        </div>
      )}
      {selectedPort && !getPortData(activePortId).isSupplyPort && activePortId !== companyHomePortId && (
        <div className="pointer-events-auto mt-1 w-full rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/95 p-3 text-sm text-[#fff4d8] shadow-xl">
          <div className="font-bold">公司總部設定</div>
          <div className="mt-1 text-xs">
            目前總部：{t(getPortData(companyHomePortId).name)}。票價會依新總部到目的城市的海路距離計算。
          </div>
          <button
            type="button"
            disabled={!canChangeCompanyBase}
            className="mt-2 w-full border-2 border-[#6b4b2b] bg-[#d9bd80] px-3 py-2 font-bold disabled:opacity-50"
            onClick={() => {
              const ok = setTradeBasePort(activePortId);
              setDispatchMessage(ok
                ? `${t(selectedPort.name)} 已設為公司總部，舊航線已清除。`
                : getLastTradeDispatchError());
              setRefresh((value) => value + 1);
            }}
          >
            設為公司總部：{t(selectedPort.name)}
          </button>
          {!canChangeCompanyBase && (
            <div className="mt-1 text-xs text-red-800">所有船隻必須先返抵目前總部，才能遷移公司總部。</div>
          )}
        </div>
      )}
      {selectedPort && (
        <div className="pointer-events-auto mt-1 max-h-[24vh] w-full overflow-y-auto rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/95 p-3 text-sm text-[#fff4d8] shadow-xl">
          <div className="mb-2 flex items-center justify-between gap-2">
            <strong>城市造船廠｜{t(selectedPort.name)}</strong>
            <span className="text-xs">船隊 {state.fleets['1'].ships.length} 艘</span>
          </div>
          <select
            className="w-full border border-[#8a7048] bg-[#fff9e9] p-2 text-xs"
            value={selectedShipDesignId}
            onChange={(event) => setSelectedShipDesignId(event.target.value)}
          >
            {Object.entries(shipData).map(([id, design]) => (
              <option key={id} value={id}>
                {t(design.name)}｜{design.basePrice.toLocaleString()} 金幣｜容量 {design.capacity}
              </option>
            ))}
          </select>
          {selectedShipDesign && (
            <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <span>船艙容量：{selectedShipDesign.capacity}</span>
              <span>最低船員：{selectedShipDesign.minimumCrew}</span>
              <span>動力：{selectedShipDesign.power}</span>
              <span>操帆：{selectedShipDesign.tacking}</span>
              <span>耐久：{selectedShipDesign.durability}</span>
              <span>價格：{selectedShipDesign.basePrice.toLocaleString()}</span>
            </div>
          )}
          <button
            type="button"
            disabled={!canPurchaseSelectedShip}
            className="mt-2 w-full border-2 border-[#6b4b2b] bg-[#d9bd80] px-3 py-2 text-xs font-bold disabled:opacity-50"
            onClick={() => {
              const ok = purchaseTransportShip(selectedShipDesignId, activePortId);
              setShipyardMessage(ok
                ? `已購買 ${t(selectedShipDesign?.name ?? selectedShipDesignId)}，新船停泊於 ${t(selectedPort.name)}。`
                : '資金不足，或此城市的工業／商業條件未達造船要求。');
              setRefresh((value) => value + 1);
            }}
          >
            在此港購買船隻
          </button>
          {shipyardMessage && <div className="mt-1 text-xs">{shipyardMessage}</div>}
          <div className="mt-1 text-[10px] text-[#806d50]">
            造船條件：工業度 {selectedShipRequirements.industry}／商業度 {selectedShipRequirements.economy}
          </div>
        </div>
      )}

      </div>
    </div>
  );
}
