import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import Right from './Right';
import Left from './Left';
import CompanyOverview from './company/CompanyOverview';
import WorldOverview from './world/WorldOverview';
import updateInterface from '../state/updateInterface';
import { classNames } from './interfaceUtils';
import useFade from './port/hooks/useFade';

import './global.css';

type Props = {
  resolve: () => void;
};

function Interface({ resolve }: Props) {
  const [timePassed, setTimePassed] = useState(0);
  const [gold, setGold] = useState(0);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'status' | 'company'>('none');

  useEffect(() => {
    resolve();
  }, []);

  useEffect(() => {
    const closeMobilePanels = () => setMobilePanel('none');
    window.addEventListener('close-mobile-panels', closeMobilePanels);
    return () => window.removeEventListener('close-mobile-panels', closeMobilePanels);
  }, []);

  // The active game is a world-map decision screen. Keep legacy port/building
  // state in the save model, but never reopen the old real-time port interface.
  updateInterface.general = (general) => {
    setTimePassed(general.timePassed);
    setGold(general.gold);
  };

  const { fade, onAnimationEnd } = useFade();

  return (
    <div className="[image-rendering:pixelated]">
      <div className={`relative flex items-stretch mobile-panels-${mobilePanel}`}>
        <Left timePassed={timePassed} gold={gold} />
        <div
          className={classNames(
            'w-[1280px] max-[900px]:w-auto max-[900px]:min-w-0 max-[900px]:flex-1 h-[800px] max-[900px]:h-screen relative select-none',
            fade ? 'fade-out' : '',
          )}
          onAnimationEnd={onAnimationEnd}
          onContextMenu={(e) => e.preventDefault()}
        >
          <WorldOverview />
          <div className="mobile-panel-switcher">
            <button type="button" onClick={() => { const opening = mobilePanel !== 'status'; if (opening) window.dispatchEvent(new Event('close-world-panel')); setMobilePanel(opening ? 'status' : 'none'); }}>船隊</button>
            <button type="button" onClick={() => { const opening = mobilePanel !== 'company'; if (opening) window.dispatchEvent(new Event('close-world-panel')); setMobilePanel(opening ? 'company' : 'none'); }}>公司／報告</button>
          </div>
        </div>
        <Right>
          <CompanyOverview />
        </Right>
      </div>
    </div>
  );
}

const renderInterface = () =>
  new Promise<void>((resolve) => {
    const container = document.getElementById('game');
    const root = createRoot(container!);
    root.render(
      <React.StrictMode>
        <Interface resolve={resolve} />
      </React.StrictMode>,
    );
  });

export default renderInterface;
