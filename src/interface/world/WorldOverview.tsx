import { useEffect, useRef, useState } from 'react';

import Assets from '../../assets';
import { WORLD_MAP_COLUMNS } from '../../constants';
import { regularPorts } from '../../data/portData';
import { getRegionalPorts } from '../../game/world/portRouteNetwork';
import { shipData } from '../../data/shipData';
import state from '../../state/state';
import { getStartFrame } from '../../game/world/worldCharacters';
import type { Ship } from '../../game/world/fleets';
import { AI_QUARTER_DAYS } from '../../state/aiVoyagePhysics';
import { getPortData } from '../../game/port/portUtils';
import { t } from '../../i18n/zhHant';
import { getPassengerRouteDistance } from '../../state/passengerRoutes';
import { getFreightTransportQuote } from '../../state/freightTransport';
import { dispatchTradeReturn, dispatchTradeShip, getLastTradeDispatchError, getPassengerServiceQuote, purchaseTransportShip } from '../../state/actionsPort';
import { getShipyardRequirements } from '../../data/shipyardRules';
import WorldNewsTicker from './WorldNewsTicker';
import QuarterControl from './QuarterControl';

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
  const [passengerCount, setPassengerCount] = useState(0);
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [selectedShipDesignId, setSelectedShipDesignId] = useState('6');
  const [shipyardMessage, setShipyardMessage] = useState('');
  // On phones, open directly on the Northern Europe–Mediterranean trade area.
  const [zoom, setZoom] = useState(() => window.innerWidth <= 900 ? 3.2 : 1);
  const [, setRefresh] = useState(0);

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

    // Reduce each original 32x32 tile to one representative pixel using the
    // browser's image resampling. This keeps the whole tile's color and alpha
    // instead of sampling one possibly-transparent center pixel.
    const tileCount = Math.floor(tileset.width / TILE_SIZE);
    const reducedTileset = document.createElement('canvas');
    reducedTileset.width = tileCount;
    reducedTileset.height = 1;
    const reducedContext = reducedTileset.getContext('2d', { willReadFrequently: true });
    if (!reducedContext) return undefined;

    reducedContext.imageSmoothingEnabled = true;
    reducedContext.imageSmoothingQuality = 'high';
    for (let tile = 0; tile < tileCount; tile += 1) {
      reducedContext.drawImage(
        tileset,
        tile * TILE_SIZE,
        0,
        TILE_SIZE,
        TILE_SIZE,
        tile,
        0,
        1,
        1,
      );
    }

    const reducedPixels = reducedContext.getImageData(0, 0, tileCount, 1).data;
    const overview = mapContext.createImageData(WORLD_MAP_COLUMNS, WORLD_MAP_ROWS);
    const overviewPixels = overview.data;

    // Transparent parts of the original tileset belong on the parchment map,
    // not on a black opaque background.
    for (let index = 0; index < tilemap.length; index += 1) {
      const tile = tilemap[index] < tileCount ? tilemap[index] : 0;
      const sourcePixel = tile * 4;
      const targetPixel = index * 4;
      const alpha = reducedPixels[sourcePixel + 3] / 255;
      const inverseAlpha = 1 - alpha;
      const red = reducedPixels[sourcePixel];
      const green = reducedPixels[sourcePixel + 1];
      const blue = reducedPixels[sourcePixel + 2];

      // Keep the original tilemap geography, rendered in a parchment palette.
      const isWater = blue > green && blue > red;
      const isLand = green >= blue && green > red;
      const ink = isLand
        ? { red: 157, green: 119, blue: 69 }
        : isWater
          ? { red: 232, green: 216, blue: 181 }
          : { red: 198, green: 171, blue: 126 };

      overviewPixels[targetPixel] = ink.red * alpha + PARCHMENT.red * inverseAlpha;
      overviewPixels[targetPixel + 1] = ink.green * alpha + PARCHMENT.green * inverseAlpha;
      overviewPixels[targetPixel + 2] = ink.blue * alpha + PARCHMENT.blue * inverseAlpha;
      overviewPixels[targetPixel + 3] = 255;
    }

    mapContext.putImageData(overview, 0, 0);

    if (window.innerWidth <= 900) {
      // Center the enlarged original map on the cities included in this game.
      // Coordinates are measured in the source map's 2160x1080 tile space.
      window.requestAnimationFrame(() => {
        const viewport = mapViewportRef.current;
        if (!viewport) return;
        const mapScale = (viewport.clientWidth / WORLD_MAP_COLUMNS) * 3.2;
        viewport.scrollLeft = 1080 * mapScale - viewport.clientWidth / 2;
        viewport.scrollTop = 350 * mapScale - viewport.clientHeight / 2;
      });
    }

    const shipSprites = Assets.images('worldShips');

    const drawMarkers = (blinkOn: boolean) => {
      markerContext.clearRect(0, 0, WORLD_MAP_COLUMNS, WORLD_MAP_ROWS);

      regionalPorts.forEach((regionalPort) => {
        const port = regularPorts[Number(regionalPort.id) - 1];
        if (!port) return;
        const isHomePort = regionalPort.id === '1';
        markerContext.beginPath();
        markerContext.fillStyle = blinkOn ? '#ffef45' : '#d52b22';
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

        const destination = getPortData(voyage.destinationPortId);
        const position = voyage.position || getPortData(voyage.originPortId).position;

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
          const start = voyage.status === 'outbound' ? origin.position : destination.position;
          const end = voyage.status === 'outbound' ? destination.position : origin.position;
          const elapsedQuarterDays =
            (state.timePassed % (AI_QUARTER_DAYS * 1440)) / 1440;
          const remainingDays = Math.max(0, voyage.remainingDays - elapsedQuarterDays);
          const progress = Math.max(
            0,
            Math.min(1, 1 - remainingDays / Math.max(1, voyage.returnDays)),
          );
          let deltaX = end.x - start.x;
          if (deltaX > WORLD_MAP_COLUMNS / 2) deltaX -= WORLD_MAP_COLUMNS;
          if (deltaX < -WORLD_MAP_COLUMNS / 2) deltaX += WORLD_MAP_COLUMNS;
          const currentX =
            ((start.x + deltaX * progress) % WORLD_MAP_COLUMNS + WORLD_MAP_COLUMNS) %
            WORLD_MAP_COLUMNS;
          const currentY = start.y + (end.y - start.y) * progress;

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

      state.tradeConvoyVoyages.forEach((voyage) => {
        const convoy = state.tradeConvoys.find((item) => item.id === voyage.convoyId);
        const leadShipNumber = convoy?.shipNumbers[0];
        const ship = leadShipNumber === undefined ? undefined : state.fleets['1'].ships[leadShipNumber];
        if (!convoy || !ship) return;
        const destination = getPortData(voyage.destinationPortId);
        const position = voyage.position || getPortData(voyage.originPortId).position;
        markerContext.beginPath();
        markerContext.strokeStyle = '#ffe08a';
        markerContext.lineWidth = 4;
        markerContext.arc(destination.position.x, destination.position.y, 14, 0, Math.PI * 2);
        markerContext.stroke();
        const frame = getStartFrame(ship, true);
        markerContext.drawImage(shipSprites, frame * 64, 0, 64, 64, position.x - 15, position.y - 15, 30, 30);
      });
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
  const selectedShipDesign = shipData[selectedShipDesignId];
  const selectedShipRequirements = getShipyardRequirements(selectedShipDesignId);
  const canPurchaseSelectedShip = Boolean(selectedPort && selectedShipDesign &&
    selectedPort.industry >= selectedShipRequirements.industry &&
    selectedPort.economy >= selectedShipRequirements.economy &&
    state.gold >= selectedShipDesign.basePrice);
  const activeOriginPortId = selectedShip?.portId ?? '1';
  const routeLength = activePortId === activeOriginPortId
    ? 0
    : getPassengerRouteDistance(activeOriginPortId, activePortId) ?? 0;
  // Use the same event-aware, ship-capacity-aware quote as the dispatch
  // action so the map preview never promises more passengers than the vessel
  // can actually accept.
  const passengerQuote = routeLength > 0
    ? getPassengerServiceQuote(selectedShipNumber, activePortId)
    : null;
  const passengerDemand = passengerQuote ?? undefined;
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

  return (
    <div className="absolute inset-0 z-40 flex flex-col border-4 border-[#6b4b2b] bg-[#ead7a5] p-3 text-[#34271d] shadow-2xl">
      <div className="mobile-world-header mb-2 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xl font-bold">世界地圖</div>
          <div className="text-xs">航運公司總覽｜點選港口查看城市與運輸需求</div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="border-2 border-[#6b4b2b] bg-[#f4e8c5] px-3 py-2 font-bold" onClick={() => setZoom((value) => Math.max(1, value - 1))}>−</button>
          <span className="text-xs font-bold">{zoom}x</span>
          <button type="button" className="border-2 border-[#6b4b2b] bg-[#f4e8c5] px-3 py-2 font-bold" onClick={() => setZoom((value) => Math.min(4, value + 1))}>＋</button>
        </div>
          <QuarterControl />
      </div>
      <WorldNewsTicker />
      <div ref={mapViewportRef} className={`min-h-0 ${selectedPort ? "min-h-[120px] flex-[3]" : "flex-1"} overflow-auto border-2 border-[#6b4b2b] bg-[#ead7a5]`}>
        <div className="relative" style={{ width: `${zoom * 100}%` }}>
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
              onClick={() => setSelectedPortId(portId)}
              className={`absolute z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-800 ${isSelected ? 'ring-1 ring-red-800' : ''}`}
              style={{ left: `${(port.position.x / WORLD_MAP_COLUMNS) * 100}%`, top: `${(port.position.y / WORLD_MAP_ROWS) * 100}%` }}
            />
          );
        })}
        </div>
      </div>
      <div className={selectedPort ? 'mt-2 min-h-0 flex-[2] overflow-y-auto' : 'mt-2 shrink-0'}>
      <div className="mt-2 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold">
        <span>城市小點：點選查看城市資訊</span>
        <span>船隻圖示：目前航行位置</span>
      </div>
      {selectedPort && (
        <div className="mt-2 max-h-[190px] shrink-0 overflow-y-auto border-2 border-[#8a7048] bg-[#f4e8c5] p-2 text-sm">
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
                <span>海路距離：{Math.round(routeLength).toLocaleString()} 單位</span>
                <span>旅客需求：{passengerDemand?.demand ?? 0} 人（本船可載 {passengerQuote?.availableSeats ?? 0} 人）</span>
                <span>客運票價：{passengerFare?.farePerPassenger ?? 0} 金幣／人</span>
                <span>事件需求倍率：{(passengerQuote?.demandMultiplier ?? 1).toFixed(2)} 倍</span>
                <span>去程貨運需求：{outboundFreight?.demandUnits ?? 0} 單位</span>
                <span>回程貨運需求：{returnFreight?.demandUnits ?? 0} 單位</span>
                <span>參考船型：{selectedShip ? t(shipData[selectedShip.id]?.name ?? selectedShip.id) : '—'}</span>
              </div>
            </>
          ) : (
            <div className="mt-2 text-red-800">此城市目前沒有可用的區域海路資料。</div>
          )}
        </div>
      )}
      {selectedPort && activePortId !== activeOriginPortId && routeLength > 0 && (
        <div className="mt-2 shrink-0 border-2 border-[#8a7048] bg-[#f4e8c5] p-2 text-sm">
          <div className="mb-2 font-bold">派遣船隻｜本回合出發</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs">
              船隻
              <select
                className="min-w-0 border border-[#8a7048] bg-[#fff9e9] p-2"
                value={selectedShipNumber}
                onChange={(event) => setSelectedShipNumber(Number(event.target.value))}
              >
                {state.fleets['1'].ships.map((ship, index) => (
                  <option key={index} value={index}>{ship.name}｜{t(shipData[ship.id]?.name ?? ship.id)}｜{t(getPortData(ship.portId ?? '1').name)}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              載客人數
              <input
                className="min-w-0 border border-[#8a7048] bg-[#fff9e9] p-2"
                type="number"
                min="0"
                max={passengerQuote?.availableSeats ?? 0}
                value={passengerCount}
                onChange={(event) => setPassengerCount(Math.max(0, Number(event.target.value) || 0))}
              />
            </label>
          </div>
          <button
            type="button"
            disabled={!state.fleets['1'].ships.length || state.tradeVoyages.some((voyage) => voyage.shipNumber === selectedShipNumber && voyage.status !== 'atDestination') || state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(selectedShipNumber))}
            className="mt-2 w-full border-2 border-[#6b4b2b] bg-[#d9bd80] px-3 py-2 font-bold disabled:opacity-50"
            onClick={() => {
              const ok = dispatchTradeShip(selectedShipNumber, activePortId, passengerCount);
              setDispatchMessage(ok ? '船隻已派出；航程將在季度結算時計算。' : getLastTradeDispatchError());
              if (ok) setPassengerCount(0);
              setRefresh((value) => value + 1);
            }}
          >
            派遣至 {t(selectedPort.name)}
          </button>
          {dispatchMessage && <div className="mt-1 text-xs">{dispatchMessage}</div>}
        </div>
      )}
      {selectedPort && (
        <div className="mt-2 max-h-[170px] shrink-0 overflow-y-auto border-2 border-[#8a7048] bg-[#f4e8c5] p-2 text-sm">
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
      {state.tradeVoyages.filter((voyage) => voyage.status === 'atDestination' && voyage.destinationPortId === activePortId).map((voyage) => (
        <button
          type="button"
          key={voyage.shipNumber}
          className="mt-2 shrink-0 border-2 border-[#6b4b2b] bg-[#d9bd80] p-2 text-xs font-bold"
          onClick={() => {
            const ok = dispatchTradeReturn(voyage.shipNumber);
            setDispatchMessage(ok ? '已下達返航命令；將於季度結算時計算。' : '返航命令未能執行。');
            setRefresh((value) => value + 1);
          }}
        >
          {state.fleets['1'].ships[voyage.shipNumber]?.name ?? '船隻'}：派船返航
        </button>
      ))}
      </div>
    </div>
  );
}
