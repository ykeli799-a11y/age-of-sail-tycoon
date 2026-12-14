import { ReactNode, useState } from 'react';

import {
  classNames,
  getCoins,
  getDate,
  getHoursMinutes,
  getIngots,
  hudClass,
} from './interfaceUtils';
import updateInterface from '../state/updateInterface';
import Sound from './sound/Sound';
import Fleet from './Fleet';
import Popover from './common/Popover';
import Items from './Items';
import Mates from './Mates';
import { t } from '../i18n/zhHant';
import { SAVED_STATE_KEY } from '../constants';
import { advanceQuarter } from '../state/actionsWorld';
import { saveState } from '../state/state';

interface Props {
  portId: string | null;
  buildingId: string | null;
  timePassed: number;
  gold: number;
  children?: ReactNode;
}

export default function Left({
  portId,
  buildingId,
  timePassed,
  gold,
  children = null,
}: Props) {
  const [dayAtSea, setDayAtSea] = useState(0);
  const [advancingQuarter, setAdvancingQuarter] = useState(false);

  updateInterface.dayAtSea = (d) => {
    setDayAtSea(d);
  };

  const inPort = portId !== null;

  return (
    <div
      className={classNames(hudClass, 'mobile-left-panel flex flex-col justify-between overflow-y-auto')}
      data-test="left"
    >
      <div className="p-5">
        <div className="text-2xl font-bold whitespace-nowrap">
          {getDate(timePassed)}
        </div>
        <div className="mb-20">
          {inPort ? getHoursMinutes(timePassed) : `第 ${dayAtSea} 天`}
        </div>
        <div className="text-sm">{t('Ingots')}</div>
        <div className="mb-4 text-right text-xl">{getIngots(gold)}</div>
        <div className="text-sm">{t('Coins')}</div>
        <div className="mb-4 text-right text-xl">{getCoins(gold)}</div>
        {Boolean(children) && <div>{children}</div>}
      </div>
      {inPort && (
        <div className="select-none">
          <Popover label={t('Mates')}>
            <Mates />
          </Popover>
          <Popover label={t('Fleet')}>
            <Fleet />
          </Popover>
          <Popover label={t('Items')}>
            <Items />
          </Popover>
        </div>
      )}
      <div className="p-5 text-right space-y-3">
        <button
          type="button"
          disabled={advancingQuarter}
          className="w-full border-2 border-[#6b4b2b] bg-[#d9bd80] px-3 py-2 text-sm font-bold text-[#34271d] shadow hover:bg-[#c9a96b] active:translate-y-px disabled:opacity-60"
          onClick={async () => {
            if (advancingQuarter) return;
            setAdvancingQuarter(true);
            try {
              const advanced = await advanceQuarter();
              if (advanced) saveState();
            } finally {
              setAdvancingQuarter(false);
            }
          }}
        >
          {advancingQuarter ? '正在結算本季…' : '結束本季／下一季'}
        </button>
        <div className="text-center text-xs text-[#6b4b2b]">每季三個月｜按下後統一結算所有船隊</div>
        <button
          type="button"
          className="w-full border-2 border-[#6b4b2b] bg-[#ead7a5] px-3 py-2 text-sm font-bold text-[#34271d] shadow hover:bg-[#d9bd80] active:translate-y-px"
          onClick={() => {
            // Start a fresh game immediately; avoid native confirmation dialogs
            // that may not be presented by some mobile webviews.
            // Mark the restart before navigation: pagehide fires on the old
            // document and would otherwise write the old save back.
            window.sessionStorage.setItem('restartGame', '1');
            window.localStorage.removeItem(SAVED_STATE_KEY);
            const restartUrl = new URL(window.location.href);
            restartUrl.searchParams.set('restart', String(Date.now()));
            window.location.assign(restartUrl.toString());
          }}
        >
          重新開始
        </button>
        <Sound portId={portId} buildingId={buildingId} />
      </div>
    </div>
  );
}
