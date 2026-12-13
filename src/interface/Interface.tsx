import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import Right from './Right';
import Left from './Left';
import PortInfo from './port/PortInfo';
import Provisions from './world/Provisions';
import Indicators from './world/Indicators';
import CompanyOverview from './company/CompanyOverview';
import Camera from './Camera';
import WorldOverview from './world/WorldOverview';
import updateInterface from '../state/updateInterface';
import Building from './port/Building';
import { classNames } from './interfaceUtils';
import useFade from './port/hooks/useFade';

import './global.css';

type Props = {
  /*
    The state of Interface is updated outside of React. This is made possible
    by assigning setStates to an outside object. Calls to that object’s methods
    are delayed until Interface has mounted.

    Using a shared Redux Store could be a solution, but changes don’t happen
    fast enough.
   */
  resolve: () => void;
};

function Interface({ resolve }: Props) {
  const [portId, setPortId] = useState<string | null>(null);
  const [buildingId, setBuildingId] = useState<string | null>(null);
  const [timePassed, setTimePassed] = useState(0);
  const [gold, setGold] = useState(0);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'status' | 'company'>('none');
  useEffect(() => {
    resolve();
  }, []);

  updateInterface.general = (general) => {
    setPortId(general.portId);
    setBuildingId(general.buildingId);
    setTimePassed(general.timePassed);
    setGold(general.gold);
  };

  const { fade, onAnimationEnd } = useFade();

  const inPort = portId !== null;

  return (
    <div className="[image-rendering:pixelated]">
      <div className={`relative flex items-stretch mobile-panels-${mobilePanel}`}>
        <Left
          portId={portId}
          buildingId={buildingId}
          timePassed={timePassed}
          gold={gold}
        >
          <Provisions hidden={inPort} />
        </Left>
        <div
          className={classNames(
            'w-[1280px] max-[900px]:w-auto max-[900px]:min-w-0 max-[900px]:flex-1 h-[800px] max-[900px]:h-screen relative select-none',
            fade ? 'fade-out' : '',
          )}
          onAnimationEnd={onAnimationEnd}
          onContextMenu={(e) => e.preventDefault()}
        >
          {buildingId !== null && <Building buildingId={buildingId} />}
          <div className="hidden">
            <Camera />
          </div>
          <WorldOverview />
          <div className="mobile-panel-switcher">
            <button type="button" onClick={() => setMobilePanel(mobilePanel === 'status' ? 'none' : 'status')}>船隊／資源</button>
            <button type="button" onClick={() => setMobilePanel(mobilePanel === 'company' ? 'none' : 'company')}>公司／報告</button>
          </div>
        </div>
        <Right>
          {inPort && <PortInfo portId={portId} />}
          <div className="hidden"><Indicators hidden={true} /></div>
          {!inPort && <CompanyOverview />}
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
