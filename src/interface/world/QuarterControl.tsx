import { useState } from 'react';

import state from '../../state/state';
import { advanceQuarter } from '../../state/actionsWorld';

const QUARTER_MINUTES = 90 * 1440;

export default function QuarterControl() {
  const [advancing, setAdvancing] = useState(false);
  const [message, setMessage] = useState('');
  const currentQuarter = Math.floor(state.timePassed / QUARTER_MINUTES) + 1;

  const finishQuarter = async () => {
    if (advancing) return;
    setAdvancing(true);
    setMessage('');
    try {
      const advanced = await advanceQuarter();
      if (!advanced) {
        setMessage('結算正在進行');
        return;
      }
      setMessage(`第 ${state.quarterlyTradeReports[0]?.quarter ?? currentQuarter} 季完成`);
    } catch {
      setMessage('結算發生錯誤，請重新載入檢查');
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={advancing}
        onClick={() => void finishQuarter()}
        className="ml-1 border-2 border-[#344b5c] bg-[#263b4c] px-4 py-2 text-sm font-bold text-[#fff4d8] shadow-xl disabled:opacity-60"
      >
        {advancing ? '結算中…' : '結束回合'}
      </button>
      {message && (
        <span className="ml-1 self-center text-[10px] font-bold text-[#fff4d8]" role="status">
          {message}
        </span>
      )}
    </>
  );
}
