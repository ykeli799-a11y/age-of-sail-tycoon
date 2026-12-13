import { ReactNode } from 'react';
import useBuilding from './hooks/useBuilding';
import {
  CharacterMessageBoxType,
  VendorMessageBoxType,
} from '../quest/getMessageBoxes';
import BuildingMenu from '../common/BuildingMenu';
import BuildingWrapper from './BuildingWrapper';
import { getFirstMateId, getGold, isLisbon } from '../../state/selectors';
import { getCrewNeeded, getPlayerFleet } from '../../state/selectorsFleet';
import { CREW_COST, recruitCrew } from '../../state/actionsPort';

const pubOptions = [
  'Recruit Crew',
  'Dismiss Crew',
  'Treat',
  'Meet',
  'Waitress',
  'Gamble',
] as const;
type PubOptions = (typeof pubOptions)[number];

const pubOptionLabels: Record<PubOptions, string> = {
  'Recruit Crew': '招募水手',
  'Dismiss Crew': '解僱水手',
  Treat: '請客喝酒',
  Meet: '會面',
  Waitress: '吧女',
  Gamble: '賭博',
};

export default function Pub() {
  const { selectOption, next, back, reset, state } = useBuilding<PubOptions>();

  const { option, step } = state;

  let vendorMessage: VendorMessageBoxType = {
    body: '嘿，水手，你一定會喜歡我們這裡的美酒！',
  };

  // Carlotta greets instead of the regular vendor
  if (isLisbon()) {
    vendorMessage = null;
  }

  let characterMessage: CharacterMessageBoxType = null;

  const menu: ReactNode = (
    <BuildingMenu
      options={pubOptions.map((s) => ({
        label: pubOptionLabels[s],
        value: s,
        disabled: s !== 'Recruit Crew' || !getPlayerFleet().length,
      }))}
      onSelect={(s) => selectOption(s)}
      onCancel={back}
      hidden={option !== null || step === -1}
    />
  );

  const children: ReactNode = null;

  if (option === 'Recruit Crew') {
    vendorMessage = null;

    const gold = getGold();
    const crewNeeded = getCrewNeeded();

    if (step === 0) {
      if (!crewNeeded) {
        characterMessage = {
          body: '我們船上的水手人數已經足夠了。',
          characterId: getFirstMateId(),
          acknowledge: back,
        };
      } else if (gold < CREW_COST) {
        characterMessage = {
          body: '我們的金幣不夠招募水手。',
          characterId: getFirstMateId(),
          acknowledge: back,
        };
      } else {
        characterMessage = {
          body: '要為我們的船隊招募一些水手嗎？',
          characterId: getFirstMateId(),
          confirm: {
            yes: next,
            no: back,
          },
        };
      }
    }

    if (step === 1) {
      characterMessage = {
        body: '喂！在場有沒有哪位硬漢水手想加入我們的船隊？',
        characterId: '1',
        acknowledge: next,
      };
    }

    if (step === 2) {
      let count = 0;

      if (crewNeeded * CREW_COST > gold) {
        count = Math.floor(gold / CREW_COST);
      } else {
        count = crewNeeded;
      }

      characterMessage = {
        body: `我們招募到了 ${count} 名水手，總共花費了 ${
          count * CREW_COST
        } 枚金幣。`,
        characterId: getFirstMateId(),
        acknowledge: () => {
          recruitCrew(count);
          reset();
        },
      };
    }
  }

  return (
    <BuildingWrapper
      buildingId="2"
      vendorMessageBox={vendorMessage}
      characterMessageBox={characterMessage}
      menu={menu}
    >
      {children}
    </BuildingWrapper>
  );
}
