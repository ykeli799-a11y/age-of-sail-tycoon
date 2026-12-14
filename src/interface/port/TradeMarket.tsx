import { useState } from 'react';
import BuildingWrapper from './BuildingWrapper';
import MessageBox from '../common/MessageBox';
import state from '../../state/state';
import {
  buyTradeGood,
  dispatchTradeShip,
  dispatchTradeReturn,
  getPassengerServiceQuote,
  dispatchTradeConvoy,
  dispatchTradeConvoyReturn,
  getLastTradeDispatchError,
  setShipOperationMode,
  createTradeConvoy,
  disbandTradeConvoy,
  exitBuilding,
  TRADE_HOME_PORT_ID,
} from '../../state/actionsPort';
import { getAvailableSpace, getPlayerFleet } from '../../state/selectorsFleet';
import { tradeGoods, TradeGoodId } from '../../data/tradeGoods';
import { getMarketQuote, getTradeGoodCategory } from '../../state/tradeMarket';
import { regularPorts } from '../../data/portData';
import { getPortData } from '../../game/port/portUtils';
import { t } from '../../i18n/zhHant';
import { getShipCapabilities } from '../../game/world/shipCapabilities';
import { getPassengerRouteDistance } from '../../state/passengerRoutes';
import { getFreightTransportQuote } from '../../state/freightTransport';

const buttonClass =
  'px-4 py-2 m-1 border-2 border-[#6b4b2b] bg-[#ead7a5] text-black text-xl disabled:opacity-40';

const tradeRegions = [
  '北歐',
  '地中海',
  '非洲',
  '新大陸',
  '中東',
  '印度',
  '東南亞',
  '東方',
  '澳洲',
] as const;
type TradeRegion = (typeof tradeRegions)[number];

const getTradeRegion = (port: (typeof regularPorts)[number]): TradeRegion => {
  if (port.marketId === '2') return '北歐';
  if (port.regionId === '2') return '新大陸';
  if (port.regionId === '3' || port.regionId === '4' || port.marketId === '4' || port.marketId === '6' || port.marketId === '9') return '非洲';
  if (port.regionId === '5') return '中東';
  if (port.regionId === '6') return '印度';
  if (port.regionId === '7') return '東南亞';
  if (port.regionId === '8') return '東方';
  if (port.marketId === '1' || port.marketId === '3' || port.marketId === '5') return '地中海';
  return '地中海';
};

const portsByTradeRegion = Object.fromEntries(
  tradeRegions.map((region) => [
    region,
    regularPorts
      .map((port, index) => ({ port, id: String(index + 1) }))
      .filter(({ port }) => getTradeRegion(port) === region),
  ]),
) as Record<TradeRegion, { port: (typeof regularPorts)[number]; id: string }[]>;


export default function TradeMarket() {
  const [, setRefresh] = useState(0);
  const [shipNumber, setShipNumber] = useState(0);
  const [selectedConvoyShips, setSelectedConvoyShips] = useState<number[]>([]);
  const [destinationPortId, setDestinationPortId] = useState('2');
  const [destinationRegion, setDestinationRegion] = useState<TradeRegion>('地中海');
  const [tab, setTab] = useState<'buy' | 'dispatch' | 'reports'>('dispatch');
  const [dispatchError, setDispatchError] = useState('');
  const [passengerCount, setPassengerCount] = useState(0);
  const fleet = getPlayerFleet();
  const selectedShip = fleet[shipNumber];
  const activeVoyage = state.tradeVoyages.find((voyage) => voyage.shipNumber === shipNumber);
  const activeConvoy = state.tradeConvoys.find((convoy) => convoy.shipNumbers.includes(shipNumber));
  const activeConvoyVoyage = activeConvoy ? state.tradeConvoyVoyages.find((voyage) => voyage.convoyId === activeConvoy.id) : undefined;
  const atDestination = activeVoyage?.status === 'atDestination' || activeConvoyVoyage?.status === 'atDestination';
  const currentPortId = activeVoyage?.status === 'atDestination'
    ? activeVoyage.destinationPortId
    : activeConvoyVoyage?.status === 'atDestination'
      ? activeConvoyVoyage.destinationPortId
      : TRADE_HOME_PORT_ID;
  const activeConvoyMembersReady = !!activeConvoy && activeConvoy.shipNumbers.every((number) =>
    fleet[number]?.cargo.some((item) => item.type in tradeGoods));
  const currentPort = getPortData(currentPortId);
  const basePortId = TRADE_HOME_PORT_ID;
  const atBase = currentPortId === basePortId;
  const effectiveDestinationPortId = destinationPortId || basePortId;
  const destinationPort = getPortData(
    atDestination ? TRADE_HOME_PORT_ID : effectiveDestinationPortId,
  );
  const freightRouteLength = !atDestination ? getPassengerRouteDistance(basePortId, effectiveDestinationPortId) : undefined;
  const freightQuote = selectedShip && freightRouteLength
    ? getFreightTransportQuote({ originPortId: basePortId, destinationPortId: effectiveDestinationPortId, routeLength: freightRouteLength, shipId: selectedShip.id })
    : undefined;
  const availableFreightUnits = freightQuote
    ? Math.max(0, Math.min(freightQuote.demandUnits, getAvailableSpace(shipNumber) - passengerCount * 4))
    : 0;
  const estimatedFreightRevenue = availableFreightUnits * (freightQuote?.farePerUnit ?? 0);
  const passengerQuote = selectedShip && !atDestination
    ? getPassengerServiceQuote(shipNumber, destinationPortId)
    : null;
  const passengerManifest = activeVoyage?.passengerCount ?? 0;

  const refresh = () => setRefresh((value) => value + 1);

  const fillCargo = () => {
    if (!selectedShip || selectedShip.operationMode === 'scheduled' || (!!activeVoyage && !atDestination) || (!!activeConvoyVoyage && !atDestination) || (!atBase && !atDestination)) return;
    const sellPortId = atDestination ? TRADE_HOME_PORT_ID : destinationPortId;
    const candidates = Object.values(tradeGoods)
      .map((good) => {
        const originQuote = getMarketQuote(currentPortId, good.id);
        const destinationQuote = getMarketQuote(sellPortId, good.id, true);
        return {
          id: good.id,
          price: originQuote.price,
          stock: originQuote.stock,
          canSellAtDestination: destinationQuote.accepts,
          margin: destinationQuote.price - originQuote.price,
        };
      })
      .filter((good) => good.stock > 0 && good.price > 0 && good.canSellAtDestination)
      .sort((a, b) => b.margin - a.margin);
    for (const good of candidates) {
      const space = getAvailableSpace(shipNumber);
      if (space <= 0 || state.gold <= 0) break;
      const quantityToBuy = Math.min(
        space,
        good.stock,
        Math.floor(state.gold / good.price),
      );
      if (quantityToBuy > 0) buyTradeGood(shipNumber, good.id, quantityToBuy);
    }
    refresh();
  };

  const dispatch = () => {
    setDispatchError('');
    const dispatched = activeConvoy
      ? atDestination
        ? dispatchTradeConvoyReturn(activeConvoy.id)
        : dispatchTradeConvoy(activeConvoy.id)
      : atDestination
        ? dispatchTradeReturn(shipNumber)
        : dispatchTradeShip(shipNumber, destinationPortId, passengerCount);
    if (dispatched) {
      setTab('dispatch');
      setPassengerCount(0);
      refresh();
    } else {
      setDispatchError(atDestination
        ? '返航派遣失敗：請確認船隻仍停泊在目的港。'
        : (getLastTradeDispatchError() || '派遣失敗，未能建立航程。'));
    }
  };

  return (
    <BuildingWrapper
      buildingId="1"
      vendorMessageBox={{
        body: atDestination
          ? '船隻已抵達目的港，已完成本航段客貨運送結算。可承接回程城市貨運後返航。'
          : '選擇目的港後，系統依城市需求與船舶性能自動安排貨運；也可搭載旅客。',
      }}
    >
      <div className="absolute left-[16px] top-[240px] w-[1240px]">
        <MessageBox>
          <div className="h-[min(700px,calc(100vh-250px))] portrait:h-[min(700px,calc(100vh-250px))] landscape:h-[430px] overflow-y-auto overscroll-contain touch-pan-y p-4 text-xl text-black">
            <div className="flex flex-wrap items-center justify-between border-b-2 border-[#8a7048] pb-3 mb-3">
              <div className="text-2xl font-bold">航運公司營運中心</div>
              <button
                type="button"
                className={buttonClass}
                onClick={() => exitBuilding()}
              >
                離開
              </button>
              <div>現金：{state.gold.toLocaleString()} 金幣</div>
              <div>根據地：{t(getPortData(basePortId).name)}</div>
              <div>目前港口：{t(currentPort.name)}</div>
            </div>
            <div className="flex gap-2 mb-3">
              
              <button className={buttonClass} onClick={() => setTab('dispatch')}>派遣船隊</button>
              <button className={buttonClass} onClick={() => setTab('reports')}>航行報告（{state.tradeReports.length}）</button>
            </div>
            {fleet.length === 0 ? (
              <div>目前沒有船隻。請先取得船隻，才能開始客貨運輸。</div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <label>
                    船隻：
                    <select
                      className="ml-2 p-2 border border-black"
                      value={shipNumber}
                      onChange={(event) => setShipNumber(Number(event.target.value))}
                    >
                      {fleet.map((ship, index) => (
                        <option value={index} key={ship.id + ship.name}>
                          {ship.name}（{getShipCapabilities(ship.id).roleLabel}・{(ship.operationMode ?? 'direct') === 'direct' ? '直營' : '定期'}）
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedShip && (
                    <>
                      <span>船艙剩餘：{getAvailableSpace(shipNumber)} 單位</span>
                      <span>船型：{getShipCapabilities(selectedShip.id).roleLabel}／{getShipCapabilities(selectedShip.id).rangeLabel}</span>
                      <span>經營方式：{(selectedShip.operationMode ?? 'direct') === 'direct' ? '直營船' : '定期船'}</span>
                      {(selectedShip.operationMode ?? 'direct') === 'scheduled' && (
                        <span>定期航線：里斯本 ⇄ {selectedShip.scheduledDestinationPortId ? t(getPortData(selectedShip.scheduledDestinationPortId).name) : '尚未設定'}</span>
                      )}
                    </>
                  )}
                  {activeVoyage && (
                    <span className="text-red-700">
                      {activeVoyage.status === 'outbound' ? '前往目的港' : activeVoyage.status === 'atDestination' ? '已抵達，等待安排回程運輸' : '返回根據地'}：
                      {Math.floor(activeVoyage.elapsedDays)}/{activeVoyage.travelDays} 天
                    </span>
                  )}
                </div>
                {tab === 'buy' && selectedShip && (
                  <>
                    {!atBase && !atDestination && (
                      <div className="text-red-700 mb-2">船隻航行中，抵達目的港後才能採購返航貨物。</div>
                    )}
                    <div className="mb-2 text-sm text-[#76552d]">
                      按下一鍵裝滿艙，系統會依預估價差由高至低採購，並受港口庫存、剩餘艙位及現金限制；同一港口採購期間單價固定。
                    </div>
                    <button
                      className={buttonClass}
                      disabled={selectedShip.operationMode === 'scheduled' || (!atBase && !atDestination) || (!!activeVoyage && !atDestination) || getAvailableSpace(shipNumber) <= 0 || state.gold <= 0}
                      onClick={fillCargo}
                    >
                      一鍵裝滿艙
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.values(tradeGoods).map((good) => {
                        const quote = getMarketQuote(currentPortId, good.id);
                        return (
                          <div key={good.id} className="flex flex-wrap items-center justify-between border border-[#9a825b] p-2">
                            <span>
                              {good.name}　單價 {quote.price.toLocaleString()}
                              <span className="ml-2 text-sm text-[#76552d]">
                                {quote.specialty ? '當地生產' : quote.imported ? '投資引進' : '無供應'}・{getTradeGoodCategory(good.id)}・庫存 {quote.stock}
                                {quote.accepts && !quote.available ? '・缺貨' : ''}
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 border-t border-[#8a7048] pt-2">
                      <strong>目前船貨：</strong>
                      {selectedShip.cargo.filter((item) => item.type in tradeGoods).length === 0
                        ? '尚無貿易貨物'
                        : selectedShip.cargo.filter((item) => item.type in tradeGoods).map((item) => (
                            <span className="mr-4" key={item.type}>
                              {tradeGoods[item.type as TradeGoodId].name} × {item.quantity}
                            </span>
                          ))}
                    </div>
                  </>
                )}
                {tab === 'dispatch' && selectedShip && (
                  <div className="space-y-3">
                    <section className="border-2 border-[#9a825b] bg-[#f5e9c8] p-3">
                      <strong>多船編隊編制</strong>
                      <div className="mt-1 text-sm">選擇至少兩艘尚未出航的直營船，建立共同編隊。航程會受隊伍中最短航程船隻限制。</div>
                      <div className="mt-2 flex flex-wrap gap-3">
                        {fleet.map((ship, index) => {
                          const alreadyGrouped = state.tradeConvoys.some((convoy) => convoy.shipNumbers.includes(index));
                          const busy = state.tradeVoyages.some((voyage) => voyage.shipNumber === index);
                          const eligible = (ship.operationMode ?? 'direct') === 'direct' && !alreadyGrouped && !busy;
                          return (
                            <label key={ship.name + index} className={`flex items-center gap-1 ${eligible ? '' : 'opacity-40'}`}>
                              <input
                                type="checkbox"
                                checked={selectedConvoyShips.includes(index)}
                                disabled={!eligible}
                                onChange={(event) => setSelectedConvoyShips((current) =>
                                  event.target.checked ? [...current, index] : current.filter((number) => number !== index)
                                )}
                              />
                              {ship.name}
                            </label>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={selectedConvoyShips.length < 2 || !destinationPortId || destinationPortId === basePortId || destinationPort.isSupplyPort}
                        onClick={() => {
                          if (createTradeConvoy(selectedConvoyShips, destinationPortId)) {
                            setSelectedConvoyShips([]);
                            refresh();
                          } else {
                            setDispatchError('編隊建立失敗：請確認至少兩艘直營船、沒有重複編隊，且所有船隻都能航行這段路線。');
                          }
                        }}
                      >建立編隊（{selectedConvoyShips.length} 艘）</button>
                      {state.tradeConvoys.length > 0 && (
                        <div className="mt-2 border-t border-[#9a825b] pt-2">
                          {state.tradeConvoys.map((convoy) => {
                            const voyage = state.tradeConvoyVoyages.find((item) => item.convoyId === convoy.id);
                            const membersReady = convoy.shipNumbers.every((number) => fleet[number]?.cargo.some((item) => item.type in tradeGoods));
                            return (
                              <div key={convoy.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c5b18a] py-1">
                                <span>
                                  <strong>{convoy.name}</strong>（{convoy.shipNumbers.length}艘）：{convoy.shipNumbers.map((number) => fleet[number]?.name || '未知船隻').join('、')}
                                  ，航線 里斯本 ⇄ {t(getPortData(convoy.destinationPortId).name)}
                                  {voyage ? `｜${voyage.status === 'outbound' ? '共同航行中' : voyage.status === 'atDestination' ? '全隊已抵達' : '全隊返航中'}` : '｜待派遣'}
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  <button type="button" className={buttonClass} disabled={!!voyage && voyage.status !== 'atDestination' || (!voyage && !membersReady) || (voyage?.status === 'atDestination' && !membersReady)} onClick={() => {
                                    const ok = voyage?.status === 'atDestination' ? dispatchTradeConvoyReturn(convoy.id) : dispatchTradeConvoy(convoy.id);
                                    if (ok) refresh(); else setDispatchError('編隊派遣失敗：請確認全隊船隻均已裝貨、沒有其他航程，且整隊航程符合最短航程船的限制。');
                                  }}>{voyage?.status === 'atDestination' ? '全隊返航' : voyage ? '航行中' : '整隊出航'}</button>
                                  <button type="button" className={buttonClass} disabled={!!voyage} onClick={() => { if (disbandTradeConvoy(convoy.id)) refresh(); }}>解散編隊</button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                    <div className="border border-[#9a825b] bg-[#f5e9c8] p-3">
                      <strong>船隻經營模式</strong>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button className={buttonClass} disabled={(selectedShip.operationMode ?? 'direct') === 'direct' || !!activeVoyage || fleet.filter((ship, index) => index !== shipNumber && (ship.operationMode ?? 'direct') === 'direct').length >= 3} onClick={() => { if (setShipOperationMode(shipNumber, 'direct')) refresh(); }}>設為直營船</button>
                        <button className={buttonClass} disabled={!!activeVoyage || !destinationPortId || destinationPortId === basePortId || destinationPort.isSupplyPort} onClick={() => { if (setShipOperationMode(shipNumber, 'scheduled', destinationPortId)) refresh(); }}>設為定期船（固定目前目的港）</button>
                      </div>
                      <div className="mt-1 text-sm">定期船會自動採購、航行、出售、採購返程貨物並返航；世界地圖仍會顯示實際船位。定期船不提供手動買賣／派遣操作，需先改回直營船。直營船數量不設上限。</div>
                    </div>
                    <div>{atDestination ? '旅客已在目的港下船並結算票價。你可以先購買回程貨物，也可以讓船隻空船返航。' : '選擇目的港，船隻將依照船速與海況實際航行；抵達後自動出售貨物並結算旅客票價。'}</div>
                    <label className="block">
                      {atDestination ? '返航目的港：' : '目的港：'}
                      {atDestination ? (
                        <strong className="ml-2">里斯本</strong>
                      ) : (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <label>
                            區域：
                            <select
                              className="ml-2 p-2 border border-black"
                              value={destinationRegion}
                              onChange={(event) => {
                                const nextRegion = event.target.value as TradeRegion;
                                setDestinationRegion(nextRegion);
                                const firstPort = portsByTradeRegion[nextRegion][0];
                                setDestinationPortId(firstPort?.id || '');
                              }}
                            >
                              {tradeRegions.map((region) => (
                                <option value={region} key={region}>
                                  {region}（{portsByTradeRegion[region].length}）
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            港口：
                            <select
                              className="ml-2 p-2 border border-black"
                              value={destinationPortId}
                              disabled={portsByTradeRegion[destinationRegion].length === 0}
                              onChange={(event) => setDestinationPortId(event.target.value)}
                            >
                              {portsByTradeRegion[destinationRegion].map(({ port, id }) => (
                                <option value={id} key={id}>
                                  {t(port.name)}
                                </option>
                              ))}
                            </select>
                          </label>
                          {portsByTradeRegion[destinationRegion].length === 0 && (
                            <div className="w-full text-red-700 text-base">
                              此區目前沒有可派遣的貿易港口；澳洲等地的據點目前屬於補給港。
                            </div>
                          )}
                        </div>
                      )}
                    </label>
                    <div className="border-2 border-[#9a825b] bg-[#f5e9c8] p-3">
                      <div className="font-bold mb-2">
                        {t(currentPort.name)} → {t(destinationPort.name)}：商品物價比較
                      </div>
                      <div className="text-sm mb-2">
                        各港口只供應當地生產或投資引進的商品，但所有港口都會收購所有商品。原產地與本地生產商品較便宜，缺少的商品類別售價較高。
                      </div>
                      <div className="max-w-[850px]">
                        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2 border-b border-[#9a825b] pb-1 font-bold text-base">
                          <span>商品／出發港買價</span>
                          <span>預估價差</span>
                        </div>
                        {Object.values(tradeGoods).map((good) => {
                          const originBuy = getMarketQuote(currentPortId, good.id).price;
                          const destinationQuote = getMarketQuote(effectiveDestinationPortId, good.id);
                          const destinationSell = getMarketQuote(effectiveDestinationPortId, good.id, true).price;
                          const margin = destinationSell - originBuy;
                          return (
                            <div key={good.id} className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2 border-b border-[#c5b18a] py-1 text-base">
                              <span className="min-w-0">
                                {good.name}（{getTradeGoodCategory(good.id)}）{destinationQuote.specialty ? ' ★' : destinationQuote.imported ? ' ◆' : ''}
                                <span className="ml-3 text-sm text-[#76552d]">買價 {originBuy.toLocaleString()}</span>
                              </span>
                              <strong className={margin >= 0 ? 'text-green-800' : 'text-red-700'}>
                                {(margin > 0 ? '+' : '') + margin.toLocaleString()}
                              </strong>
                            </div>
                          );
                        })}
                      </div>
                      {destinationPort.isSupplyPort && (
                        <div className="text-red-700 mt-2">此港口目前不開放船隊貿易。</div>
                      )}
                    </div>
                    {dispatchError && <div role="alert" className="mb-2 border border-red-700 bg-red-100 p-2 text-red-800">{dispatchError}</div>}
                    {!atDestination && !activeConvoy && (
                      <section className="border-2 border-[#9a825b] bg-[#f5e9c8] p-3">
                        <strong>旅客運輸</strong>
                        <div className="mt-1 text-sm">
                          本航線依實際海上航程計價；節慶、疫病、戰爭等事件會改變兩端港口的旅客需求。
                          每位旅客占用 4 單位船艙空間，與貨物共用載運容量。
                        </div>
                        {passengerQuote ? (
                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            <span>市場需求：{passengerQuote.demand} 人</span>
                            <span>可用客位：{passengerQuote.availableSeats} 人</span>
                            <span>票價：{passengerQuote.farePerPassenger.toLocaleString()} 金幣／人</span>
                            <label className="flex items-center gap-2">
                              招攬旅客：
                              <input
                                className="w-24 border border-black p-2"
                                type="number"
                                min={0}
                                max={passengerQuote.availableSeats}
                                step={1}
                                value={passengerCount}
                                onChange={(event) => setPassengerCount(Math.max(0, Math.min(passengerQuote.availableSeats, Math.floor(Number(event.target.value) || 0))))}
                              />
                            </label>
                            <strong>預估客運收入：{(passengerCount * passengerQuote.farePerPassenger).toLocaleString()} 金幣</strong>
                            {!passengerQuote.canSail && <span className="text-red-700">此船型無法航行這段距離。</span>}
                          </div>
                        ) : (
                          <div className="mt-2 text-red-700">目前無法取得此航線的客運報價。</div>
                        )}
                      </section>
                    )}
                    <button
                      className={buttonClass}
                      disabled={selectedShip.operationMode === 'scheduled' || (activeConvoy
                        ? (activeConvoyVoyage?.status === 'outbound' || activeConvoyVoyage?.status === 'returning' || (atDestination ? !activeConvoyMembersReady : !atBase || !activeConvoyMembersReady))
                        : (atDestination ? ((activeVoyage?.returnFreightUnits ?? 0) <= 0 && !selectedShip.cargo.some((item) => item.type in tradeGoods) && passengerManifest <= 0) : !atBase || !!activeVoyage || !destinationPortId || availableFreightUnits <= 0 && passengerCount <= 0 && !selectedShip.cargo.some((item) => item.type in tradeGoods) || destinationPortId === basePortId || destinationPort.isSupplyPort || (passengerCount > 0 && (!passengerQuote?.canSail || passengerCount > (passengerQuote?.availableSeats ?? 0)))))}
                      onClick={dispatch}
                    >
                      {atDestination ? '承接回程貨運，派船返航' : '承接貨運／客運，派遣船隻'}
                    </button>
                    {!atBase && !atDestination && <div className="text-red-700">船隻尚未抵達目的港，暫時不能派遣返航。</div>}
                    {!atDestination && freightQuote && <div className="mt-2 text-sm">城市貨運需求 {freightQuote.demandUnits} 單位｜本船可承運 {availableFreightUnits} 單位｜預估貨運收入 {estimatedFreightRevenue.toLocaleString()} 金幣</div>}
                    {(activeVoyage?.status === 'outbound' || activeConvoyVoyage?.status === 'outbound') && <div>{activeConvoy ? '整支編隊正以最慢船速度共用航線前往目的港。' : '船隻正在前往目的港。'}</div>}
                    {(activeVoyage?.status === 'returning' || activeConvoyVoyage?.status === 'returning') && <div>{activeConvoy ? '整支編隊正在共用航線載貨返航。' : '船隻正在載貨返航。'}</div>}
                  </div>
                )}
                {tab === 'reports' && (
                  <div className="max-h-[340px] overflow-auto">
                    {state.tradeVoyages.map((voyage) => {
                      const destination = getPortData(voyage.destinationPortId);
                      const ship = fleet[voyage.shipNumber];
                      return (
                        <div className="border-b border-[#9a825b] py-2" key={voyage.shipNumber}>
                          {ship?.name || '船隻'}：{voyage.status === 'outbound' ? '航向' : '返航'} {t(destination.name)}，
                          {voyage.elapsedDays}/{voyage.travelDays} 天；貨運 {voyage.freightUnits ?? 0} 單位；旅客 {voyage.passengerCount ?? 0} 人；目前運輸收入 {voyage.revenue.toLocaleString()}
                        </div>
                      );
                    })}
                    {state.quarterlyTradeReports.map((report) => (
                      <div className="border-b border-[#9a825b] py-2" key={`quarter-${report.generatedAt}`}>
                        <strong>季度結算 {report.quarter + 1}</strong>：定期船 {report.scheduledShipCount} 艘、海上航行 {report.shipsAtSea} 艘；完成航程 {report.completedVoyages} 次；營收 {report.revenue.toLocaleString()}、成本 {report.purchaseCost.toLocaleString()}，
                        <strong className={report.profit >= 0 ? 'text-green-800' : 'text-red-700'}>{report.profit >= 0 ? '獲利' : '虧損'} {Math.abs(report.profit).toLocaleString()}</strong>
                      </div>
                    ))}
                    {state.tradeReports.map((report, index) => (
                      <div className="border-b border-[#9a825b] py-2" key={report.completedAt + report.shipName + index}>
                        {report.shipName} 往返 {t(report.destinationName)}：成本 {report.purchaseCost.toLocaleString()}，
                        客貨運收入 {report.revenue.toLocaleString()}，
                        <strong className={report.profit >= 0 ? 'text-green-800' : 'text-red-700'}>
                          {report.profit >= 0 ? '利潤' : '虧損'} {Math.abs(report.profit).toLocaleString()}
                        </strong>
                        {(report.freightUnits ?? 0) > 0 && <div className="text-sm">貨運承載 {report.freightUnits} 單位</div>}
                        {(report.passengerCount ?? 0) > 0 && (
                          <div className="text-sm">客運載客 {report.passengerCount} 人，票價收入 {(report.passengerRevenue ?? 0).toLocaleString()} 金幣</div>
                        )}
                      </div>
                    ))}
                    {state.tradeConvoyVoyages.map((voyage) => {
                      const convoy = state.tradeConvoys.find((item) => item.id === voyage.convoyId);
                      return <div className="border-b border-[#9a825b] py-2" key={voyage.convoyId}>{convoy?.name || '編隊'}（{convoy?.shipNumbers.length || 0}艘）：{voyage.status === 'outbound' ? '共同航向' : voyage.status === 'atDestination' ? '全隊抵達' : '共同返航'} {t(getPortData(voyage.destinationPortId).name)}，航程進度 {Math.floor(voyage.elapsedDays * 100)}%。</div>;
                    })}
                    {!state.tradeVoyages.length && !state.tradeConvoyVoyages.length && !state.tradeReports.length && <div>目前沒有航行紀錄。</div>}
                  </div>
                )}
              </>
            )}
          </div>
        </MessageBox>
      </div>
    </BuildingWrapper>
  );
}
