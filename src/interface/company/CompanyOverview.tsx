import state from '../../state/state';
import { getPortData } from '../../game/port/portUtils';
import { shipData } from '../../data/shipData';
import { t } from '../../i18n/zhHant';

const formatMoney = (value: number) => Math.round(value).toLocaleString();

export default function CompanyOverview() {
  const activeVoyages = state.tradeVoyages.filter((voyage) =>
    voyage.daysRemaining !== undefined
      ? voyage.daysRemaining > 0
      : voyage.elapsedDays > 0 && voyage.elapsedDays < voyage.travelDays,
  ).length;
  const tradeRecords = state.tradeReports;
  const completedVoyages = state.quarterlyTradeReports.reduce(
    (sum, report) => sum + report.completedVoyages,
    0,
  );
  const totalRevenue = state.quarterlyTradeReports.reduce((sum, report) => sum + report.revenue, 0);
  const totalProfit = state.quarterlyTradeReports.reduce((sum, report) => sum + report.profit, 0);
  const latestQuarter = state.quarterlyTradeReports[0];
  const latestReport = tradeRecords[0];

  return (
    <div className="h-full overflow-y-auto p-4 text-[#34271d]">
      <div className="mb-3 border-b-2 border-[#8a7048] pb-2">
        <div className="text-lg font-bold">航運公司</div>
        <div className="text-xs">玩家船隊｜公司營運</div>
      </div>

      <section className="mb-4">
        <div className="text-xs font-bold text-[#765632]">公司可用資金</div>
        <div className="text-2xl font-bold text-right">{formatMoney(state.gold)}</div>
        <div className="text-right text-xs">金幣</div>
      </section>

      <section className="mb-4 border-y border-[#b99b68] py-3">
        <div className="mb-2 text-sm font-bold">營運概況</div>
        <div className="flex justify-between text-sm">
          <span>進行中航線</span>
          <strong>{activeVoyages}</strong>
        </div>
        <div className="flex justify-between text-sm">
          <span>已完成航次</span>
          <strong>{completedVoyages}</strong>
        </div>
        <div className="flex justify-between text-sm">
          <span>已記錄營業收入</span>
          <strong>{formatMoney(totalRevenue)}</strong>
        </div>
        <div className="flex justify-between text-sm">
          <span>已記錄營運損益</span>
          <strong className={totalProfit < 0 ? 'text-red-800' : 'text-green-900'}>
            {formatMoney(totalProfit)}
          </strong>
        </div>
      </section>

      <section className="mb-4 border-b border-[#b99b68] pb-3">
        <div className="mb-2 text-sm font-bold">玩家船隊｜{state.fleets['1'].ships.length} 艘</div>
        {state.fleets['1'].ships.length ? (
          <div className="space-y-2">
            {state.fleets['1'].ships.map((ship, index) => {
              const voyage = state.tradeVoyages.find((item) => item.shipNumber === index);
              const isUnderway = Boolean(voyage && (
                voyage.daysRemaining !== undefined
                  ? voyage.daysRemaining > 0
                  : voyage.elapsedDays > 0 && voyage.elapsedDays < voyage.travelDays
              ));
              const status = !voyage || !isUnderway
                ? (ship.portId ?? state.tradeBasePortId ?? '1') === (state.tradeBasePortId ?? '1')
                  ? `待命：${t(getPortData(ship.portId ?? state.tradeBasePortId ?? '1').name)}`
                  : `停泊：${t(getPortData(ship.portId ?? '1').name)}`
                : voyage.status === 'outbound'
                  ? `去程：${t(getPortData(voyage.originPortId).name)} → ${t(getPortData(voyage.destinationPortId).name)}`
                  : `返航：${t(getPortData(voyage.destinationPortId).name)} → ${t(getPortData(voyage.originPortId).name)}`;
              const design = shipData[ship.id];
              return (
                <div key={index} className="border-b border-[#d0bd98] pb-2 last:border-0">
                  <div className="flex justify-between gap-2 text-xs font-bold">
                    <span>{ship.name}｜{t(design?.name ?? ship.id)}</span>
                    <span>{status}</span>
                  </div>
                  <div className="text-[10px] text-[#806d50]">
                    可用容量 {Math.max(0, (design?.capacity ?? 0) - (design?.minimumCrew ?? 0))}｜船員 {ship.crew}｜動力 {design?.power ?? 0}｜操帆 {design?.tacking ?? 0}｜耐久 {ship.durability}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-[#806d50]">尚未購買船隻，請在世界地圖選擇城市造船。</div>
        )}
      </section>

      <section className="mb-4 border-b border-[#b99b68] pb-3">
        <div className="mb-2 text-sm font-bold">電腦商會營運</div>
        <div className="space-y-2">
          {state.aiCompanies.map((company) => {
            const report = state.aiCompanyQuarterlyReports.find(
              (item) => item.companyId === company.id,
            );
            const fleetSummary = Object.entries(
              company.fleetShipIds.reduce<Record<string, number>>((counts, shipId) => {
                counts[shipId] = (counts[shipId] ?? 0) + 1;
                return counts;
              }, {}),
            )
              .map(([shipId, count]) => `${t(shipData[shipId]?.name ?? `船型 ${shipId}`)} ×${count}`)
              .join('、');
            const fleetCargoCapacity = company.fleetShipIds.reduce(
              (total, shipId) => {
                const design = shipData[shipId];
                return total + Math.max(0, (design?.capacity ?? 0) - (design?.minimumCrew ?? 0));
              },
              0,
            );
            const voyageSummary = company.fleetVoyages.map((voyage) => {
              const remainingDays = Math.max(0, voyage.remainingDays);
              const direction = voyage.status === 'outbound' ? '去程' : '返航';
              return `${t(shipData[voyage.shipId]?.name ?? `船型 ${voyage.shipId}`)} → ${t(getPortData(voyage.destinationPortId).name)}（${direction}，約 ${Math.ceil(remainingDays)} 天）`;
            }).join('；');
            return (
              <div key={company.id} className="border-b border-[#d0bd98] pb-2 last:border-0">
                <div className="flex justify-between gap-2 text-xs font-bold">
                  <span>{company.name}｜總部 {t(getPortData(company.homePortId).name)}</span>
                  <span>{formatMoney(company.cash)}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span>累計航次 {company.completedVoyages}</span>
                  <span className={company.lastQuarterProfit < 0 ? 'text-red-800' : 'text-green-900'}>
                    上季 {company.lastQuarterProfit >= 0 ? '+' : ''}{formatMoney(company.lastQuarterProfit)}
                  </span>
                </div>
                <div className="text-[10px] text-[#806d50]">
                  營運航線 {company.activeRoutes.length} 條｜客運 {company.activePassengerRoutes.length}／貨運 {company.activeFreightRoutes.length}｜船隊 {company.fleetShipIds.length} 艘
                </div>
                <div className="text-[10px] text-[#806d50]">
                  船隊貨艙 {fleetCargoCapacity} 單位｜{fleetSummary || '尚未購置船隻'}
                </div>
                <div className="text-[10px] text-[#806d50]">
                  在途：{voyageSummary || '目前沒有航行中的船隻'}
                </div>
                <div className="text-[10px] text-[#806d50]">
                  累計載客 {company.passengersCarried} 人｜客運收入 {formatMoney(company.passengerRevenue)}
                </div>
                <div className="text-[10px] text-[#806d50]">
                  上季客運 {company.lastQuarterPassengerCount} 人｜收入 {formatMoney(company.lastQuarterPassengerRevenue)}
                </div>
                {report && (
                  <div className="text-[10px] text-[#806d50]">
                    第 {report.quarter} 季｜總收入 {formatMoney(report.revenue)}｜總成本 {formatMoney(report.purchaseCost + report.fleetPurchaseCost)}｜損益 {formatMoney(report.profit)}｜事件預估收入損失 {formatMoney(report.eventLoss ?? 0)}
                    ｜到港客運 {report.passengerCount} 人／收入 {formatMoney(report.passengerRevenue)}
                    <div>總航線 {report.activeRoutes} 條（客運 {report.activePassengerRoutes}／貨運 {report.activeFreightRoutes}）｜船隊 {report.fleetCapacityShips} 艘｜新增 {report.routesAdded}／停辦 {report.routesSuspended}</div>
                    <div>船隊貨艙 {report.fleetCargoCapacity} 單位｜客貨運輸成本 {formatMoney(report.passengerCost)}｜管理費 {formatMoney(report.overheadCost ?? Math.max(0, report.purchaseCost - report.passengerCost))}｜購船支出 {formatMoney(report.fleetPurchaseCost)}｜在途船隻 {report.shipsAtSea} 艘</div>
                    <div>本季到港 {report.voyagesArrived} 航次｜在途乘客 {report.passengersInTransit} 人／貨物 {report.freightInTransit ?? 0} 單位</div>
                    <div>已運送乘客 {report.passengerCount} 人｜貨物 {report.cargoUnits} 單位｜客位 {report.passengerCapacity} 席</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mb-4 border-b border-[#b99b68] pb-3">
        <div className="mb-2 text-sm font-bold">世界事件</div>
        {state.worldEvents.filter((event) => event.endsDay > Math.floor(state.timePassed / 1440)).length ? (
          <div className="space-y-2">
            {state.worldEvents
              .filter((event) => event.endsDay > Math.floor(state.timePassed / 1440))
              .slice(0, 4)
              .map((event) => (
                <div key={event.id} className="text-xs">
                  <div className="font-bold">{event.title}</div>
                  <div className="text-[#806d50]">{event.description}</div>
                  <div className="text-[10px]">尚餘 {event.endsDay - Math.floor(state.timePassed / 1440)} 天</div>
                </div>
              ))}
          </div>
        ) : (
          <div className="text-xs text-[#806d50]">目前沒有重大事件</div>
        )}
      </section>

      <section className="mb-4 border-b border-[#b99b68] pb-3">
        <div className="mb-2 text-sm font-bold">最近季度報告</div>
        {latestQuarter ? (
          <div className="space-y-1 text-xs">
            <div>營運季度：第 {latestQuarter.quarter} 季</div>
            <div>完成航次：{latestQuarter.completedVoyages}</div>
            <div>營業收入：{formatMoney(latestQuarter.revenue)}</div>
            <div>營運成本：{formatMoney(latestQuarter.purchaseCost)}</div>
            <div>購船支出：{formatMoney(latestQuarter.fleetPurchaseCost ?? 0)}</div>
            <div>事件預估收入損失：{formatMoney(latestQuarter.eventLoss ?? 0)}</div>
            {latestReport?.eventName && <div>最近遭遇：{latestReport.eventName}</div>}
            <div>客運載客：{latestQuarter.passengerCount} 人</div>
            <div>客運收入：{formatMoney(latestQuarter.passengerRevenue)}</div>
            <div>在途乘客：{latestQuarter.passengersInTransit ?? 0} 人｜在途貨物：{latestQuarter.freightInTransit ?? 0} 單位</div>
            <div className="font-bold">
              本季損益：{formatMoney(latestQuarter.profit)}
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#806d50]">尚未產生季度報告</div>
        )}
      </section>

      <section>
        <div className="mb-2 text-sm font-bold">最近營運紀錄</div>
        {latestReport ? (
          <div className="space-y-1 text-xs">
            <div>目的城市：{latestReport.destinationName}</div>
            <div>營業收入：{formatMoney(latestReport.revenue)}</div>
            <div>營運成本：{formatMoney(latestReport.purchaseCost)}</div>
            <div className={latestReport.profit < 0 ? 'font-bold text-red-800' : 'font-bold text-green-900'}>
              本次航線損益：{formatMoney(latestReport.profit)}
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#806d50]">尚無完成的營運紀錄</div>
        )}
      </section>
    </div>
  );
}
