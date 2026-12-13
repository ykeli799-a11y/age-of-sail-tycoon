import Shipyard from './shipyard/Shipyard';
import BuildingMenu from '../common/BuildingMenu';
import Harbor from './harbor/Harbor';
import BuildingWrapper from './BuildingWrapper';
import { buildings } from '../../data/buildingData';
import useBuilding from './hooks/useBuilding';
import Lodge from './Lodge';
import Bank from './bank/Bank';
import Church from './Church';
import ItemShop from './ItemShop';
import Pub from './Pub';
import { t } from '../../i18n/zhHant';
import TradeMarket from './TradeMarket';

interface Props {
  buildingId: string;
}

export default function Building({ buildingId }: Props) {
  const { options } = buildings[buildingId];
  const { back } = useBuilding();

  if (buildingId === '1') {
    return <TradeMarket />;
  }

  if (buildingId === '2') {
    return <Pub />;
  }

  if (buildingId === '3') {
    return <Shipyard />;
  }

  if (buildingId === '4') {
    return <Harbor />;
  }

  if (buildingId === '5') {
    return <Lodge />;
  }

  if (buildingId === '9') {
    return <Bank />;
  }

  if (buildingId === '10') {
    return <ItemShop />;
  }

  if (buildingId === '11') {
    return <Church />;
  }

  const menu = (
    <BuildingMenu
      options={options.map((option) => ({
        label: t(option),
        value: option,
        disabled: option !== 'Sail',
      }))}
      onSelect={() => {}}
      onCancel={back}
    />
  );

  return (
    <BuildingWrapper
      buildingId={buildingId}
      vendorMessageBox={{
        body: '此功能尚未實裝。按下 ESC 離開此建築。',
      }}
      menu={menu}
    />
  );
}
