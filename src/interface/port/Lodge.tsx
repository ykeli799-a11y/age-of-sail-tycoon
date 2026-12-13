import { useEffect } from 'react';
import useBuilding from './hooks/useBuilding';
import { VendorMessageBoxType } from '../quest/getMessageBoxes';
import BuildingMenu from '../common/BuildingMenu';
import BuildingWrapper from './BuildingWrapper';
import { checkIn } from '../../state/actionsPort';

const lodgeOptions = ['Check In', 'Gossip', 'Port Info'] as const;
type LodgeOptions = (typeof lodgeOptions)[number];

const lodgeDisabledOptions: LodgeOptions[] = ['Gossip', 'Port Info'];

const lodgeOptionLabels: Record<LodgeOptions, string> = {
  'Check In': '投宿',
  'Gossip': '打聽消息',
  'Port Info': '港口情報',
};

export default function Lodge() {
  const { selectOption, back, state } = useBuilding<LodgeOptions>();

  const { option } = state;

  useEffect(() => {
    if (option === 'Check In') {
      checkIn();
    }
  }, [option]);

  const vendorMessage: VendorMessageBoxType = {
    body: '歡迎光臨，旅途一定累了吧，請好好休息。',
  };

  const menu = (
    <BuildingMenu
      options={lodgeOptions.map((s) => ({
        label: lodgeOptionLabels[s],
        value: s,
        disabled: lodgeDisabledOptions.includes(s),
      }))}
      onSelect={(s) => selectOption(s)}
      onCancel={back}
      hidden={option !== null}
    />
  );

  return (
    <BuildingWrapper
      buildingId="5"
      vendorMessageBox={vendorMessage}
      menu={menu}
    />
  );
}
