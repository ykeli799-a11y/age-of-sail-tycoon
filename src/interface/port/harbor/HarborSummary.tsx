import MessageBox from '../../common/MessageBox';
import { getLoadPercent, getPlayerFleet } from '../../../state/selectorsFleet';
import ProgressBar from '../../common/ProgressBar';
import { provisions } from '../../../game/world/fleets';
import { shipData } from '../../../data/shipData';
import { getDaysProvisionsWillLast } from '../../../state/selectorsFleet';
import { t } from '../../../i18n/zhHant';
import state from '../../../state/state';
import { getPortData } from '../../../game/port/portUtils';
import { tradeGoods, TradeGoodId } from '../../../data/tradeGoods';

export default function HarborSummary() {
  return (
    <div className="absolute top-[48px] left-[16px]" data-test="harborSummary">
      <MessageBox>
        <div className="px-4 py-2">
          <div className="flex items-center">
            <div className="w-56 text-green-600">{t('Ship')}</div>
            <div className="w-24 text-purple-600 text-right">{t('Crew')}</div>
            <div className="w-24 text-orange-700 text-right">耐久度</div>
            <div className="w-24 text-[#d34100]">{t('Load')}</div>
            <div className="w-24 text-blue-600 text-right">{t('Water')}</div>
            <div className="w-24 text-blue-600 text-right">{t('Food')}</div>
          </div>
          {getPlayerFleet().map((ship, i) => {
            const loadPercent = getLoadPercent(i);

            return (
              <div className="mt-2" key={`${ship.id}-${ship.name}`}>
              <div className="flex items-center">
                <div className="w-56 text-2xl">{t(ship.name)}</div>
                <div className="w-24 text-2xl text-right">{ship.crew}/{shipData[ship.id].maximumCrew}</div>
                <div className="w-24 text-2xl text-right">{ship.durability}/{shipData[ship.id].durability}</div>
                <div className="w-24">
                  <ProgressBar percent={loadPercent} />
                </div>
                {provisions.slice(0, 2).map((provision) => {
                  const { quantity = 0 } =
                    ship.cargo.find((items) => items.type === provision) || {};

                  return (
                    <div className="w-24 text-2xl text-right" key={provision}>
                      {quantity}
                    </div>
                  );
                })}
              </div>
              <div className="ml-2 mt-1 text-base text-[#4b3928]">
                {(() => {
                  const voyage = state.tradeVoyages.find((item) => item.shipNumber === i);
                  const voyageStatus = !voyage
                    ? '停泊中'
                    : voyage.status === 'outbound'
                      ? `航行前往：${getPortData(voyage.destinationPortId).name}`
                      : voyage.status === 'atDestination'
                        ? `已抵達：${getPortData(voyage.destinationPortId).name}，等待裝貨`
                        : `返航中：${getPortData(voyage.originPortId).name}`;
                  const cargoText = ship.cargo
                    .filter((item) => item.quantity > 0)
                    .map((item) => {
                      const name = item.type in tradeGoods
                        ? tradeGoods[item.type as TradeGoodId].name
                        : item.type === 'water'
                          ? '淡水'
                          : item.type === 'food'
                            ? '糧食'
                            : item.type === 'lumber'
                              ? '木材'
                              : '砲彈';
                      return `${name} ${item.quantity}`;
                    })
                    .join('、') || '空艙';
                  return `狀態：${voyageStatus}　貨物：${cargoText}`;
                })()}
              </div>
              </div>
            );
          })}
          <div className="mt-3 border-t border-[#8a7048] pt-2 text-lg">
            自動補給：船隻停靠根據地時，系統會自動補足最低船員及約 10 天份水糧（依船艙空間與金幣調整）。
            <span className="ml-3">目前補給可維持：{getDaysProvisionsWillLast()} 天</span>
          </div>
        </div>
      </MessageBox>
    </div>
  );
}
