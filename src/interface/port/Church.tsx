import { ReactNode, useRef } from 'react';
import useBuilding from './hooks/useBuilding';
import { VendorMessageBoxType } from '../quest/getMessageBoxes';
import BuildingMenu from '../common/BuildingMenu';
import BuildingWrapper from './BuildingWrapper';
import { donate, pray } from '../../state/actionsPort';
import { getAtMosque, getGold } from '../../state/selectors';
import InputNumber from '../common/InputNumber';

const churchOptions = ['Pray', 'Donate'] as const;
type ChurchOptions = (typeof churchOptions)[number];

const churchOptionLabels: Record<ChurchOptions, string> = {
  Pray: '祈禱',
  Donate: '奉獻',
};

export default function Church() {
  const { selectOption, next, back, reset, state } =
    useBuilding<ChurchOptions>(true);

  const wasLargeDonation = useRef(false);

  const atMosque = getAtMosque();

  const { option, step } = state;

  let vendorMessage: VendorMessageBoxType = {
    body: '歡迎來到本教堂。',
  };

  let menu: ReactNode = (
    <BuildingMenu
      options={churchOptions.map((s) => ({
        label: churchOptionLabels[s],
        value: s,
      }))}
      onSelect={(s) => selectOption(s)}
      onCancel={back}
      hidden={option !== null || step === -1}
    />
  );

  let children: ReactNode;

  if (option === 'Pray') {
    vendorMessage = {
      body: '讓我們祈禱上帝保佑您。',
      acknowledge: () => {
        pray();
        reset();
      },
    };
  }

  if (option === 'Donate') {
    const gold = getGold();

    if (step === 0) {
      if (!gold) {
        // TODO this should be a characterMessage
        vendorMessage = {
          body: `您身上沒有金幣。`,
          acknowledge: reset,
        };
      } else {
        vendorMessage = {
          body: `您的善款將用於救濟窮人。請問您要奉獻多少？`,
        };

        children = (
          <InputNumber
            limit={gold}
            onComplete={(amount) => {
              if (donate(amount) >= 10) {
                wasLargeDonation.current = true;
              }

              next();
            }}
            onCancel={reset}
          />
        );
      }
    }

    if (step === 1) {
      vendorMessage = {
        body: wasLargeDonation.current
          ? '感謝您的慷慨解囊，天父一定會保佑您的。'
          : '歡迎隨時再來。',
        acknowledge: reset,
      };
    }
  }

  if (step === -1) {
    vendorMessage = {
      body: '願上帝保佑您的旅途平安！',
      acknowledge: back,
    };
  }

  if (atMosque) {
    vendorMessage = {
      body: '我尊重您的好奇心，但異教徒禁止進入真主的殿堂。',
      acknowledge: () => back(2),
    };

    menu = null;
  }

  return (
    <BuildingWrapper
      buildingId={!atMosque ? '11' : '13'}
      vendorMessageBox={vendorMessage}
      menu={menu}
    >
      {children}
    </BuildingWrapper>
  );
}
