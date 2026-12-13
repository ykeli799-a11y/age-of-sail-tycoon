import { useEffect, useRef, useState } from 'react';

import Assets from '../../assets';
import { WORLD_MAP_COLUMNS } from '../../constants';
import { regularPorts, supplyPorts } from '../../data/portData';
import { shipData } from '../../data/shipData';
import state from '../../state/state';
import { getStartFrame } from '../../game/world/worldCharacters';
import type { Ship } from '../../game/world/fleets';
import { AI_QUARTER_DAYS } from '../../state/aiVoyagePhysics';
import { getPortData } from '../../game/port/portUtils';
import { t } from '../../i18n/zhHant';
import { investInPortTrade } from '../../state/actionsPort';
import { getPortSpecialties, getTradeInvestmentInfo, getMarketQuote, TRADE_INVESTMENT_STEP } from '../../state/tradeMarket';
import { tradeGoods } from '../../data/tradeGoods';
import WorldNewsTicker from './WorldNewsTicker';

const WORLD_MAP_ROWS = 1080;
const TILE_SIZE = 32;
const PARCHMENT = { red: 226, green: 207, blue: 166 };

export default function WorldOverview() {
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const markerCanvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedPortId, setSelectedPortId] = useState<string | null>(null);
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

      regularPorts.forEach((port, index) => {
        const isHomePort = index === 0;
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

      supplyPorts.forEach((port) => {
        markerContext.beginPath();
        markerContext.fillStyle = '#9bd6e8';
        markerContext.strokeStyle = '#183b4a';
        markerContext.lineWidth = 0.6;
        markerContext.arc(port.position.x, port.position.y, 1.5, 0, Math.PI * 2);
        markerContext.fill();
        markerContext.stroke();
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
  const selectedPortData = getPortData(activePortId);
  const investment = getTradeInvestmentInfo(activePortId);
  const localGoods = Array.from(getPortSpecialties(activePortId));
  const importedGoods = investment.unlockedGoods;
  const investAmount = Math.min(TRADE_INVESTMENT_STEP, Math.max(0, investment.target - investment.invested));
  const canInvest = !!selectedPort && !selectedPortData.isSupplyPort &&
    investment.progress < 100 && state.gold >= investAmount && investAmount > 0;

  return (
    <div className="absolute inset-0 z-40 flex flex-col border-4 border-[#6b4b2b] bg-[#ead7a5] p-3 text-[#34271d] shadow-2xl">
      <div className="mb-2 flex shrink-0 items-center justify-between gap-3">
        <div>
          <div className="text-xl font-bold">世界地圖</div>
          <div className="text-xs">航運公司總覽｜點選港口查看城市資料與市場</div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="border-2 border-[#6b4b2b] bg-[#f4e8c5] px-3 py-2 font-bold" onClick={() => setZoom((value) => Math.max(1, value - 1))}>−</button>
          <span className="text-xs font-bold">{zoom}x</span>
          <button type="button" className="border-2 border-[#6b4b2b] bg-[#f4e8c5] px-3 py-2 font-bold" onClick={() => setZoom((value) => Math.min(4, value + 1))}>＋</button>
        </div>
      </div>
      <WorldNewsTicker />
      <div ref={mapViewportRef} className="min-h-0 flex-1 overflow-auto border-2 border-[#6b4b2b] bg-[#ead7a5]">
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
        {regularPorts.map((port, index) => {
          const portId = String(index + 1);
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
      <div className="mt-2 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold">
        <span>城市小點：點選查看城市資訊</span>
        <span>船隻圖示：目前航行位置</span>
      </div>
      {selectedPort && (
        <div className="mt-2 max-h-[190px] shrink-0 overflow-y-auto border-2 border-[#8a7048] bg-[#f4e8c5] p-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-base">{t(selectedPort.name)}｜城市市場</strong>
            <span>現金：{state.gold.toLocaleString()} 金幣</span>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
            <span>商業度：{selectedPort.economy}/1000</span>
            <span>工業度：{selectedPort.industry}/1000</span>
            <span>商業度影響投資成本</span>
            <span>工業度影響庫存與補貨</span>
          </div>
          <div className="mt-2">
            <strong>當地供應：</strong>
            {localGoods.length ? localGoods.map((id) => tradeGoods[id].name).join('、') : '尚無主要商品'}
          </div>
          <div className="mt-1">
            <strong>投資引進：</strong>
            {importedGoods.length ? importedGoods.map((id) => tradeGoods[id].name).join('、') : '尚未引進外地商品'}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span>商業投資進度：{Math.floor(investment.progress)}%（{investment.invested.toLocaleString()} / {investment.target.toLocaleString()}）</span>
            <span>{investment.nextGood ? `下一項：${tradeGoods[investment.nextGood].name}` : '已達最高貿易等級'}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden border border-[#8a7048] bg-[#d7c49a]">
            <div className="h-full bg-[#8b6b32]" style={{ width: `${investment.progress}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#76552d]">
              {investment.nextGood
                ? `再投資至 ${Math.ceil(investment.nextUnlockPercent || 100)}% 可解鎖 ${tradeGoods[investment.nextGood].name}；投入資金依城市商業度調整。`
                : '此城市已解鎖所有可引進商品。'}
            </span>
            <button
              type="button"
              disabled={!canInvest}
              onClick={() => {
                if (investInPortTrade(activePortId)) setRefresh((value) => value + 1);
              }}
              className="shrink-0 border-2 border-[#6b4b2b] bg-[#ead7a5] px-3 py-2 font-bold disabled:opacity-40"
            >
              {investment.progress >= 100 ? '投資已完成' : `投資 ${investAmount.toLocaleString()} 金幣`}
            </button>
          </div>
          {selectedPortData.isSupplyPort && <div className="mt-1 text-red-800">補給港不能投資貿易市場。</div>}
          {!canInvest && investment.progress < 100 && !selectedPortData.isSupplyPort && state.gold < investAmount && (
            <div className="mt-1 text-red-800">金幣不足，無法投資。</div>
          )}
          <div className="mt-1 text-xs text-[#76552d]">
            {Object.values(tradeGoods).filter((good) => getMarketQuote(activePortId, good.id).accepts).length} 種商品可交易；◆ 為投資引進商品。
          </div>
        </div>
      )}
    </div>
  );
}
