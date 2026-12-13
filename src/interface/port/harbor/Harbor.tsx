import { ReactNode, useEffect } from 'react';

import BuildingMenu from '../../common/BuildingMenu';
import { setSail } from '../../../state/actionsWorld';
import { autoSupplyFleetAtHome } from '../../../state/actionsPort';
import BuildingWrapper from '../BuildingWrapper';
import useBuilding from '../hooks/useBuilding';
import useCancel from '../hooks/useCancel';
import {
  CharacterMessageBoxType,
  VendorMessageBoxType,
} from '../../quest/getMessageBoxes';
import {
  hasCrewAssigned,
  getPlayerFleet,
  getDaysProvisionsWillLast,
} from '../../../state/selectorsFleet';
import HarborSummary from './HarborSummary';

const harborOptions = ['Fleet', 'Sail', 'Moor'] as const;
type HarborOptions = (typeof harborOptions)[number];

const harborDisabledOptions: HarborOptions[] = ['Moor'];

const harborOptionLabels: Record<HarborOptions, string> = {
  Fleet: '船隊狀況',
  Sail: '出港',
  Moor: '停泊',
};

export default function Harbor() {
  const { selectOption, back, state } = useBuilding<HarborOptions>();

  useEffect(() => {
    autoSupplyFleetAtHome();
  }, []);

  const { option } = state;

  // The main menu owns Escape while visible. When a harbor sub-screen is open,
  // keep Escape wired so the player can return to the harbor menu.
  useCancel(option !== null ? back : undefined);

  let vendorMessage: VendorMessageBoxType = {
    body: '喂，夥計，準備要出港了嗎？',
  };

  let characterMessage: CharacterMessageBoxType = null;

  const menu = (
    <BuildingMenu
      options={harborOptions.map((s) => ({
        label: harborOptionLabels[s],
        value: s,
        disabled: harborDisabledOptions.includes(s) || !getPlayerFleet().length,
      }))}
      onSelect={(s) => selectOption(s)}
      onCancel={back}
      hidden={option !== null}
    />
  );

  let children: ReactNode;

  let dark = false;

  if (option === 'Fleet') {
    children = <HarborSummary />;
  }

  if (option === 'Sail') {
    if (hasCrewAssigned()) {
      const days = getDaysProvisionsWillLast();

      if (days > 0) {
        characterMessage = {
          body:
            days >= 10
              ? `目前的補給還能航行 ${days} 天。要立刻出港嗎？`
              : '補給撐不了幾天了。這樣也要出港嗎？',
          characterId: '32',
          confirm: {
            yes: () => {
              setSail();
            },
            no: back,
          },
        };
      } else {
        characterMessage = {
          body: '沒帶補給就出海，大家會餓死的！',
          characterId: '32',
          acknowledge: back,
        };
      }
    } else {
      characterMessage = {
        body: '還有船隻沒有分配船員，這樣是沒辦法出航的。',
        characterId: '32',
        acknowledge: back,
      };
    }

    children = <HarborSummary />;

    dark = true;
  }

  return (
    <BuildingWrapper
      buildingId="4"
      vendorMessageBox={vendorMessage}
      characterMessageBox={characterMessage}
      menu={menu}
      dark={dark}
    >
      {children}
    </BuildingWrapper>
  );
}
