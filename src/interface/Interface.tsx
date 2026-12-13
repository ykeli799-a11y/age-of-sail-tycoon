import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import Right from './Right';
import Left from './Left';
import PortInfo from './port/PortInfo';
import Provisions from './world/Provisions';
import Indicators from './world/Indicators';
import Camera from './Camera';
import WorldOverview from './world/WorldOverview';
import updateInterface from '../state/updateInterface';
import Building from './port/Building';
import { classNames } from './interfaceUtils';
import useFade from './port/hooks/useFade';
import state from '../state/state';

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
  const [showWorldMap, setShowWorldMap] = useState(false);
  const [voyageShipNumbers, setVoyageShipNumbers] = useState<number[]>(() =>
    state.tradeVoyages.map((voyage) => voyage.shipNumber),
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      setVoyageShipNumbers(state.tradeVoyages.map((voyage) => voyage.shipNumber));
    }, 500);
    return () => window.clearInterval(interval);
  }, []);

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
      <div className="flex items-stretch">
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
            'w-[1280px] h-[800px] relative select-none',
            fade ? 'fade-out' : '',
          )}
          onAnimationEnd={onAnimationEnd}
          onContextMenu={(e) => e.preventDefault()}
        >
          {inPort && (
            <button
              type="button"
              className="absolute left-4 top-4 z-30 border-2 border-[#6b4b2b] bg-[#ead7a5] px-4 py-2 text-sm font-bold text-[#34271d] shadow"
              onClick={() => setShowWorldMap(true)}
            >
              世界地圖
            </button>
          )}
          {buildingId !== null && <Building buildingId={buildingId} />}
          <div className={buildingId ? 'hidden' : ''}>
            <Camera />
          </div>
          <div
            className={classNames(
              'absolute right-4 bottom-4 z-20 flex max-h-[calc(100%-32px)] w-[340px] flex-col gap-2 overflow-y-auto',
              voyageShipNumbers.length ? '' : 'hidden',
            )}
          >
            {voyageShipNumbers.map((shipNumber) => {
              const ship = state.fleets['1'].ships[shipNumber];
              const voyage = state.tradeVoyages.find((item) => item.shipNumber === shipNumber);
              if (!ship || !voyage) return null;
              return (
                <div
                  key={shipNumber}
                  className="shrink-0 border-4 border-[#6b4b2b] bg-[#ead7a5] p-2 shadow-xl"
                >
                  <div className="mb-1 flex items-center justify-between text-sm font-bold text-[#34271d]">
                    <span>{ship.name}</span>
                    <span>{voyage.status === 'returning' ? '返航中' : voyage.status === 'atDestination' ? '等待裝貨' : '航行中'}</span>
                  </div>
                  <canvas
                    id={`voyage-camera-${shipNumber}`}
                    width="320"
                    height="200"
                    className="block h-[160px] w-full border-2 border-[#6b4b2b] [image-rendering:pixelated]"
                  />
                </div>
              );
            })}
          </div>
          {showWorldMap && (
            <WorldOverview onClose={() => setShowWorldMap(false)} />
          )}
        </div>
        <Right>
          {inPort && <PortInfo portId={portId} />}
          <Indicators hidden={inPort} />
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
