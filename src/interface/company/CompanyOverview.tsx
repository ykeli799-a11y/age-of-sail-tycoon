import { useEffect, useState } from 'react';

import { shipData } from '../../data/shipData';
import { getPortData } from '../../game/port/portUtils';
import state from '../../state/state';
import { getPlayerFleet } from '../../state/selectorsFleet';
import { t } from '../../i18n/zhHant';

export default function CompanyOverview() {
  const [, setRefresh] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setRefresh((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const ships = getPlayerFleet();
  const directShips = ships.filter((ship) => (ship.operationMode ?? 'direct') === 'direct');
  const scheduledShips = ships.filter((ship) => ship.operationMode === 'scheduled');
  const activeVoyages = state.tradeVoyages;
  const activeConvoys = state.tradeConvoyVoyages;
  const latestQuarter = state.quarterlyTradeReports[state.quarterlyTradeReports.length - 1];
  const latestReport = state.tradeReports[state.tradeReports.length - 1];

  const money = state.gold.toLocaleString();
  const formatShip = (ship: (typeof ships)[number]) =>
    ship.name || shipData[ship.id]?.name || '未命名船隻';

  return (
    <div className="h-full overflow-y-auto p-4 text-[#34271d]">
      <div className="mb-3 border-b-2 border-[#8a7048] pb-2">
        <div className="text-lg font-bold">航運公司</div>
        <div className="text-xs">里斯本總部｜營運總覽</div>
      </div>

      <section className="mb-4">
        <div className="text-xs font-bold text-[#765632]">公司資金</div>
        <div className="text-2xl font-bold text-right">{money}</div>
        <div className="text-right text-xs">金幣</div>
      </section>

      <section className="mb-4 border-y border-[#b99b68] py-3">
        <div className="mb-2 text-sm font-bold">船隊配置</div>
        <div className="flex justify-between text-sm"><span>直營船</span><strong>{directShips.length} / 3</strong></div>
        <div className="flex justify-between text-sm"><span>定期船</span><strong>{scheduledShips.length}</strong></div>
        <div className="flex justify-between text-sm"><span>航行中航線</span><strong>{activeVoyages.length + activeConvoys.length}</strong></div>
      </section>

      <section className="mb-4">
        <div className="mb-2 text-sm font-bold">直營船隊</div>
        {directShips.length === 0 ? (
          <div className="text-xs text-[#806d50]">尚未配置直營船</div>
        ) : directShips.slice(0, 3).map((ship, index) => {
          const voyage = activeVoyages.find((item) => item.shipNumber === ships.indexOf(ship));
          const destination = voyage ? t(getPortData(voyage.destinationPortId).name) : '';
          const status = voyage
            ? voyage.status === 'returning' ? '返航中' : voyage.status === 'atDestination' ? '目的港停泊' : '航行中'
            : '待命';
          return (
            <div className="mb-2 border-b border-[#c9b184] pb-2" key={ship.name + index}>
              <div className="text-sm font-bold">{index + 1}. {formatShip(ship)}</div>
              <div className="flex justify-between text-xs">
                <span>{status}</span>
                <span>{destination}</span>
              </div>
            </div>
          );
        })}
      </section>

      <section className="mb-4 border-t border-[#b99b68] pt-3">
        <div className="mb-2 text-sm font-bold">定期航線</div>
        {scheduledShips.length === 0 ? (
          <div className="text-xs text-[#806d50]">尚未配置定期船</div>
        ) : scheduledShips.map((ship, index) => (
          <div className="mb-1 flex justify-between gap-2 text-xs" key={ship.name + index}>
            <span className="truncate">{formatShip(ship)}</span>
            <span className="shrink-0">{ship.scheduledDestinationPortId ? t(getPortData(ship.scheduledDestinationPortId).name) : '待設定'}</span>
          </div>
        ))}
      </section>

      <section className="border-t border-[#b99b68] pt-3">
        <div className="mb-2 text-sm font-bold">營運報告</div>
        {latestQuarter ? (
          <div className="mb-2 text-xs">
            <div>最近季度：第 {latestQuarter.quarter} 季</div>
            <div>完成航次：{latestQuarter.completedVoyages}</div>
            <div>營業收入：{latestQuarter.revenue.toLocaleString()}</div>
            <div>營運損益：{latestQuarter.profit.toLocaleString()}</div>
          </div>
        ) : <div className="text-xs text-[#806d50]">尚無季度報告</div>}
        {latestReport && (
          <div className="mt-2 border-t border-[#c9b184] pt-2 text-xs">
            <div className="font-bold">最近一筆航次</div>
            <div>{latestReport.shipName}｜{latestReport.destinationName}</div>
            <div>損益：{latestReport.profit.toLocaleString()}</div>
          </div>
        )}
      </section>
    </div>
  );
}
