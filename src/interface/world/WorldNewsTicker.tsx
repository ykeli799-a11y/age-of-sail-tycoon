import { useEffect, useState } from 'react';

import state from '../../state/state';
import type { WorldNewsItem } from '../../state/state';

const severityStyle: Record<WorldNewsItem['severity'], string> = {
  good: 'border-green-800 bg-[#e4edcf] text-green-950',
  warning: 'border-amber-800 bg-[#f4e3b5] text-[#60400e]',
  danger: 'border-red-900 bg-[#efd0bd] text-red-950',
  info: 'border-[#806b4b] bg-[#eee0bf] text-[#44351f]',
};

export default function WorldNewsTicker() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (state.worldNews.length ? (current + 1) % state.worldNews.length : 0));
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const news = state.worldNews;
  const activeEvents = state.worldEvents.filter(
    (event) => event.endsDay > Math.floor(state.timePassed / 1440),
  );
  const item = news.length ? news[index % news.length] : undefined;

  return (
    <div
      className={`mb-2 flex min-h-9 shrink-0 items-center gap-2 border-2 px-3 py-1 text-xs ${item ? severityStyle[item.severity] : severityStyle.info}`}
      aria-live="polite"
    >
      <strong className="shrink-0">世界快報</strong>
      <span className="min-w-0 flex-1 truncate">
        {item ? `${item.headline}｜${item.detail}` : '目前各地商路平穩，尚無重大事件。'}
      </span>
      <span className="shrink-0 font-bold">進行中事件 {activeEvents.length}</span>
    </div>
  );
}
