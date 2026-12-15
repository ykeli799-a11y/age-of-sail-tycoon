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
  const rivalReports = latestReport
    ? state.aiCompanyQuarterlyReports.filter((report) => report.quarter === latestReport.quarter)
    : [];
  const rivalProfit = rivalReports.reduce((total, report) => total + report.profit, 0);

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
      setMessage(
        report
          ? `第 ${report.quarter} 季結算完成：玩家運輸收入 ${formatMoney(report.revenue)} 金幣；電腦商會 ${companies.length} 家，合計損益 ${formatMoney(companies.reduce((total, item) => total + item.profit, 0))} 金幣。`
          : '本季結算完成。',
      );
    } catch {
      setMessage('季度結算發生錯誤，請重新載入後檢查營運紀錄。');
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
      <div className="text-right text-xs font-bold">
        <div>第 {currentQuarter} 季｜決策階段</div>
        <div className="text-[10px] font-normal">每回合結算三個月</div>
      </div>
      <button
        type="button"
        disabled={advancing}
        onClick={() => void finishQuarter()}
        className="border-2 border-[#6b4b2b] bg-[#b68a43] px-3 py-2 text-xs font-bold text-[#fff8e8] disabled:opacity-60"
      >
        {advancing ? '正在結算…' : '結束本季／進入下一季'}
      </button>
      {message && (
        <div className="w-full text-right text-[10px] leading-4" role="status">
          {message}
        </div>
      )}
      {latestReport && (
        <div className="w-full text-right text-[10px] text-[#765632]">
          最近結算：第 {latestReport.quarter} 季｜完成航次 {latestReport.completedVoyages}｜收入 {formatMoney(latestReport.revenue)}｜電腦商會損益 {formatMoney(rivalProfit)}
        </div>
      )}
    </div>
  );
}
