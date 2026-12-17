import { useState } from 'react';

import state from '../../state/state';
import { advanceQuarter } from '../../state/actionsWorld';

const QUARTER_MINUTES = 90 * 1440;

const formatMoney = (value: number): string => Math.round(value).toLocaleString();

export default function QuarterControl() {
  const [advancing, setAdvancing] = useState(false);
  const [message, setMessage] = useState('');

  const currentQuarter = Math.floor(state.timePassed / QUARTER_MINUTES) + 1;
  const latestReport = state.quarterlyTradeReports[0];
  const latestWorldNews = Array.isArray(latestReport?.worldNews) ? latestReport.worldNews : [];
  const playerRouteReports = latestReport
    ? state.tradeReports.filter((report) => report.completedAt === latestReport.generatedAt)
    : [];
  const rivalReports = latestReport
    ? state.aiCompanyQuarterlyReports.filter((report) => report.quarter === latestReport.quarter)
    : [];
  const rivalProfit = rivalReports.reduce((total, report) => total + report.profit, 0);
  const rivalExpenses = rivalReports.reduce((total, report) => total + report.purchaseCost + report.fleetPurchaseCost, 0);

  const finishQuarter = async () => {
    if (advancing) return;
    setAdvancing(true);
    setMessage('');
    try {
      const advanced = await advanceQuarter();
      if (!advanced) {
        setMessage('本季結算正在進行，請稍候。');
        return;
      }
      const report = state.quarterlyTradeReports[0];
      const companies = state.aiCompanyQuarterlyReports.filter(
        (item) => item.quarter === report?.quarter,
      );
      const companiesProfit = companies.reduce((total, item) => total + item.profit, 0);
      setMessage(
        report
          ? `第 ${report.quarter} 季結算完成｜玩家收入 ${formatMoney(report.revenue)}／成本 ${formatMoney(report.purchaseCost + (report.fleetPurchaseCost ?? 0) + (report.subsidiaryCost ?? 0))}／損益 ${formatMoney(report.profit)}｜事件預估收入損失 ${formatMoney(report.eventLoss ?? 0)}｜商會損益 ${formatMoney(companiesProfit)}`
          : '本季結算完成。',
      );
    } catch {
      setMessage('季度結算發生錯誤，請重新載入後檢查營運紀錄。');
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <div className="pointer-events-auto absolute bottom-10 right-2 z-30 flex w-[min(42vw,340px)] min-w-[245px] flex-col items-stretch gap-2 rounded-lg border-2 border-[#d8bd83] bg-[#202d3b]/95 p-3 text-[#fff4d8] shadow-xl">
      <div className="text-right text-xs font-bold text-[#fff4d8]">
        <div>第 {currentQuarter} 季｜決策階段</div>
        <div className="text-[10px] font-normal">每回合結算三個月</div>
      </div>
      <div className="text-right text-[10px] text-[#f0d9a5]">
        航線面板中的預定派遣，會在本次結算開始時正式採用。
      </div>
      <button
        type="button"
        disabled={advancing}
        onClick={() => void finishQuarter()}
        className="rounded border-2 border-[#f0d28e] bg-[#a97932] px-3 py-2 text-xs font-bold text-white shadow-md disabled:opacity-60"
      >
        {advancing ? '正在結算…' : '結束本季／進入下一季'}
      </button>
      {message && (
        <div className="text-right text-[10px] leading-4 text-[#fff4d8]" role="status">
          {message}
        </div>
      )}
      {latestReport && (
        <>
          <div className="hidden min-[901px]:block w-full text-right text-[9px] leading-3 text-[#765632]">
            上季：收入 {formatMoney(latestReport.revenue)}｜總成本 {formatMoney(latestReport.purchaseCost + (latestReport.fleetPurchaseCost ?? 0) + (latestReport.subsidiaryCost ?? 0))}｜玩家損益 {formatMoney(latestReport.profit)}｜商會成本 {formatMoney(rivalExpenses)}／損益 {formatMoney(rivalProfit)}｜事件 {latestWorldNews.length} 則
          </div>
          <details className="w-full rounded border border-[#d8bd83] bg-[#314355] text-left text-[11px] text-[#fff4d8]">
            <summary className="cursor-pointer px-2 py-2 font-bold">
              查看第 {latestReport.quarter} 季營運明細｜航線 {playerRouteReports.length} 條｜電腦商會 {rivalReports.length} 家
            </summary>
            <div className="max-h-64 space-y-2 overflow-y-auto border-t border-[#8d754b] p-2">
              <section>
                <div className="mb-1 font-bold">玩家公司｜航線結算</div>
                {playerRouteReports.length ? playerRouteReports.map((report, index) => (
                  <div key={`${report.shipName}-${report.destinationName}-${index}`} className="mb-1 border-b border-[#d0bd98] pb-1">
                    <div className="font-bold">{report.shipName}｜{report.destinationName}</div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                      <span>收入：{formatMoney(report.revenue)}</span>
                      <span>營運成本：{formatMoney(report.purchaseCost)}</span>
                      <span>損益：{formatMoney(report.profit)}</span>
                      <span>旅客：{report.passengerCount ?? 0} 人</span>
                      <span>貨物：{report.freightUnits ?? 0} 單位</span>
                      <span>完成往返：{report.completedRoundTrips ?? 0} 次</span>
                    </div>
                    {report.eventName && <div className="text-red-800">遭遇事件：{report.eventName}｜預估收入損失 {formatMoney(report.eventLoss ?? 0)}</div>}
                  </div>
                )) : <div className="text-[#806d50]">本季沒有完成結算的航段；未完成航程會保留至下一季。</div>}
              </section>
              <section>
                <div className="mb-1 font-bold">電腦商會｜季度營運</div>
                {rivalReports.length ? rivalReports.map((report) => (
                  <div key={report.companyId} className="mb-1 border-b border-[#d0bd98] pb-1">
                    <div className="font-bold">{report.companyName}</div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                      <span>收入：{formatMoney(report.revenue)}</span>
                      <span>總成本：{formatMoney(report.purchaseCost + report.fleetPurchaseCost)}</span>
                      <span>客貨運輸成本：{formatMoney(report.passengerCost)}</span>
                      <span>管理費：{formatMoney(report.overheadCost ?? Math.max(0, report.purchaseCost - report.passengerCost))}</span>
                      <span>購船支出：{formatMoney(report.fleetPurchaseCost)}</span>
                      <span>損益：{formatMoney(report.profit)}</span>
                      <span>現金：{formatMoney(report.closingCash)}</span>
                      <span>旅客：{report.passengerCount} 人</span>
                      <span>貨物：{report.cargoUnits} 單位</span>
                      <span>營運航線：{report.activeRoutes} 條</span>
                      <span>船隻在航：{report.shipsAtSea} 艘</span>
                    </div>
                    {(report.eventLoss ?? 0) > 0 && <div className="text-red-800">事件預估收入損失：{formatMoney(report.eventLoss ?? 0)}</div>}
                  </div>
                )) : <div className="text-[#806d50]">目前沒有商會結算資料。</div>}
              </section>
              <section>
                <div className="mb-1 font-bold">本季世界事件</div>
                <div className="mb-1 text-[10px] text-[#806d50]">事件預估收入損失代表事件造成的未實現運輸收入，已反映在實際收入中，不會再重複列為成本。</div>
                {latestWorldNews.length ? latestWorldNews.map((news) => (
                  <div key={news.id} className="border-b border-[#d0bd98] py-0.5">
                    <span className="font-bold">{news.headline}</span>｜{news.detail}
                  </div>
                )) : <div className="text-[#806d50]">本季沒有重大新聞。</div>}
              </section>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
