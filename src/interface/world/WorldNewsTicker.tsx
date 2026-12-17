import { useEffect, useState } from 'react';

import state from '../../state/state';
import type { WorldNewsItem } from '../../state/state';

const severityStyle: Record<WorldNewsItem['severity'], string> = {
  good: 'text-emerald-200',
  warning: 'text-amber-200',
  danger: 'text-red-200',
  info: 'text-slate-100',
};

export default function WorldNewsTicker() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((current) => (state.worldNews.length ? (current + 1) % state.worldNews.length : 0));
    }, 9000);
    return () => window.clearInterval(timer);
  }, []);

  const news = state.worldNews;
  const activeEvents = state.worldEvents.filter(
    (event) => event.endsDay > Math.floor(state.timePassed / 1440),
  );
  const item = news.length ? news[index % news.length] : undefined;
  const message = item
    ? `${item.headline}｜${item.detail}`
    : '目前各地商路平穩，尚無重大事件。';
  const tickerText = activeEvents.length
    ? `${message}　｜　進行中事件 ${activeEvents.length}`
    : message;

  return (
    <div className={`flex h-7 items-center overflow-hidden border-t border-[#d8bd83] bg-[#202d3b]/95 px-3 text-xs shadow-lg ${item ? severityStyle[item.severity] : severityStyle.info}`} aria-live="polite">
      <strong className="mr-3 shrink-0">世界快報</strong>
      <div className="min-w-0 flex-1 overflow-hidden">
        <span
          key={item?.id ?? 'calm-news'}
          className="block w-max whitespace-nowrap"
          style={{ animation: 'world-news-scroll 28s linear infinite' }}
        >
          {tickerText}
        </span>
      </div>
      <style>{`@keyframes world-news-scroll { from { transform: translateX(100%); } to { transform: translateX(-100%); } }`}</style>
    </div>
  );
}
