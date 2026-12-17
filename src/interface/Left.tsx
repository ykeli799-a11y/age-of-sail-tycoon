import state from '../state/state';
import { getPortData } from '../game/port/portUtils';
import { shipData } from '../data/shipData';
import { getAIShipSpeedKnots } from '../state/aiVoyagePhysics';
import { t } from '../i18n/zhHant';
import { SAVED_STATE_KEY } from '../constants';

interface Props {
  timePassed: number;
  gold: number;
}

const formatMoney = (value: number) => Math.round(value).toLocaleString();

export default function Left({ timePassed, gold }: Props) {
  const homePortId = state.tradeBasePortId ?? '1';
  const homePort = getPortData(homePortId);
  const quarter = Math.floor(timePassed / (90 * 1440)) + 1;

  return (
    <aside className="mobile-left-panel w-[180px] max-[900px]:w-[104px] shrink-0 flex flex-col overflow-y-auto border-r-2 border-[#8a7048] bg-[#f4e8c5] p-4 text-[#34271d]">
      <div className="mb-3 border-b-2 border-[#8a7048] pb-2">
        <div className="text-xl font-bold">玩家船隊</div>
        <div className="mt-1 text-xs">第 {quarter} 季｜三個月一回合</div>
        <div className="mt-1 text-xs">公司總部：{t(homePort.name)}</div>
      </div>

      <section className="mb-4 border-b border-[#b99b68] pb-3">
        <div className="text-xs font-bold text-[#765632]">公司可用資金</div>
        <div className="mt-1 text-right text-xl font-bold">{formatMoney(gold)} 金幣</div>
      </section>

      <section className="flex-1">
        <div className="mb-2 text-sm font-bold">船隻狀態｜{state.fleets['1'].ships.length} 艘</div>
        {state.fleets['1'].ships.length ? (
          <div className="space-y-3">
            {state.fleets['1'].ships.map((ship, index) => {
              const voyage = state.tradeVoyages.find((item) => item.shipNumber === index);
              const design = shipData[ship.id];
              const currentPort = getPortData(ship.portId ?? homePortId);
              const daysRemaining = voyage
                ? Math.max(0, voyage.daysRemaining ?? voyage.travelDays - voyage.elapsedDays)
                : 0;
              const isReturning = voyage?.status === 'returning' || voyage?.status === 'atDestination';
              const status = !voyage
                ? `停泊：${t(currentPort.name)}`
                : daysRemaining > 0
                  ? isReturning ? '返航途中' : '去程途中'
                  : isReturning ? '等待返航' : '總部待命';
              const route = voyage
                ? isReturning
                  ? `${t(getPortData(voyage.destinationPortId).name)} → ${t(homePort.name)}`
                  : `${t(homePort.name)} → ${t(getPortData(voyage.destinationPortId).name)}`
                : '';

              return (
                <div key={index} className="border-b border-[#d0bd98] pb-2 last:border-0">
                  <div className="flex items-start justify-between gap-2 text-sm font-bold">
                    <span>{ship.name}</span>
                    <span className="text-xs">{status}</span>
                  </div>
                  <div className="mt-1 text-xs text-[#806d50]">
                    {t(design?.name ?? ship.id)}｜容量 {Math.max(0, (design?.capacity ?? 0) - (design?.minimumCrew ?? 0))}｜航速 {getAIShipSpeedKnots(ship.id)} 節｜耐久 {ship.durability}｜火力 {design?.usedGuns ?? 0}/{design?.maximumGuns ?? 0}
                  </div>
                  {voyage && (
                    <>
                      <div className="mt-1 text-xs">{route}</div>
                      <div className="mt-1 text-[11px] text-[#806d50]">
                        剩餘航行 {Math.ceil(daysRemaining)} 天｜在途乘客 {voyage.passengersOnboard ?? 0} 人｜在途貨物 {voyage.freightOnboard ?? 0} 單位
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-[#806d50]">尚未購買船隻。請在世界地圖選擇城市造船。</div>
        )}
      </section>

      <button
        type="button"
        className="mt-4 w-full border-2 border-[#6b4b2b] bg-[#ead7a5] px-3 py-2 text-sm font-bold text-[#34271d] shadow hover:bg-[#d9bd80] active:translate-y-px"
        onClick={() => {
          window.sessionStorage.setItem('restartGame', '1');
          window.localStorage.removeItem(SAVED_STATE_KEY);
          const restartUrl = new URL(window.location.href);
          restartUrl.searchParams.set('restart', String(Date.now()));
          window.location.assign(restartUrl.toString());
        }}
      >
        重新開始
      </button>
    </aside>
  );
}
