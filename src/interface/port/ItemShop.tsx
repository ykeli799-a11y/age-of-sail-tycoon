import { ReactNode, useRef, useState } from 'react';
import useBuilding from './hooks/useBuilding';
import { VendorMessageBoxType } from '../quest/getMessageBoxes';
import BuildingMenu from '../common/BuildingMenu';
import BuildingWrapper from './BuildingWrapper';
import {
  getPlayerItems,
  getItemShopStock,
  getPlayerItem,
  getGold,
} from '../../state/selectors';
import { itemData, ItemId } from '../../data/itemData';
import { t } from '../../i18n/zhHant';
import ItemShopItemBox from '../ItemShopItemBox';
import {
  buyItem,
  ITEM_SHOP_SELL_MULTIPLIER,
  sellItem,
} from '../../state/actionsPort';

const itemShopOptions = ['Buy', 'Sell'] as const;
type ItemShopOptions = (typeof itemShopOptions)[number];

const itemShopOptionLabels: Record<ItemShopOptions, string> = {
  Buy: '購買',
  Sell: '出售',
};

// TODO haggling, items that cannot be sold, equipment limit
export default function ItemShop() {
  const { selectOption, next, back, reset, state } =
    useBuilding<ItemShopOptions>();

  const hasBought = useRef(false);
  const [selectedItemId, setSelectedItemId] = useState<ItemId>();

  const hasSold = useRef(false);
  const [selectedItemI, setSelectedItemI] = useState<number>();

  const { option, step } = state;

  let vendorMessage: VendorMessageBoxType = {
    body: '歡迎光臨，請問需要什麼？',
  };

  const menu: ReactNode = (
    <BuildingMenu
      options={itemShopOptions.map((s) => ({
        label: itemShopOptionLabels[s],
        value: s,
      }))}
      onSelect={(s) => selectOption(s)}
      onCancel={back}
      hidden={option !== null || step === -1}
    />
  );

  let menu2: ReactNode;

  let children: ReactNode;

  if (option === 'Buy') {
    if (getGold()) {
      vendorMessage = {
        body: !hasBought.current
          ? '相信一定能找到您中意的東西。'
          : '還有其他感興趣的東西嗎？',
      };

      menu2 = (
        <BuildingMenu
          title="道具"
          options={getItemShopStock().map((item) => ({
            label: t(item.name),
            value: item.id,
          }))}
          onSelect={(itemId) => {
            setSelectedItemId(itemId);
            next();
          }}
          onCancel={back}
          level2
          hidden={step !== 0}
        />
      );
    } else {
      vendorMessage = {
        body: '看來您身上沒有金幣呢。',
        acknowledge: back,
      };
    }

    if (selectedItemId) {
      if (step === 1) {
        const item = itemData[selectedItemId];

        vendorMessage = {
          body: `這件「${t(item.name)}」要價 ${item.price} 枚金幣，確定要買嗎？`,
          confirm: {
            yes: () => {
              if (!buyItem(selectedItemId)) {
                next();
                return;
              }

              hasBought.current = true;

              if (getGold()) {
                back();
              } else {
                reset();
              }
            },
            no: () => {
              setSelectedItemId(undefined);
              back();
            },
          },
        };

        children = <ItemShopItemBox item={item} />;
      }

      if (step === 2) {
        vendorMessage = {
          body: `很抱歉，您的金幣似乎不夠。`,
          acknowledge: () => back(2),
        };
      }
    }
  }

  if (option === 'Sell') {
    const items = getPlayerItems();

    if (!items.length) {
      vendorMessage = {
        body: '您身上沒有任何道具。',
        acknowledge: back,
      };
    } else {
      vendorMessage = {
        body: !hasSold.current
          ? '請問您要出售哪一件道具？'
          : '還有其他要賣給我的嗎？',
      };

      menu2 = (
        <BuildingMenu
          title="道具"
          options={items.map((item, i) => ({
            label: t(item.name),
            value: i,
          }))}
          onSelect={(i) => {
            setSelectedItemI(i);
            next();
          }}
          onCancel={back}
          level2
          hidden={step !== 0}
        />
      );
    }

    if (selectedItemI !== undefined) {
      if (step === 1) {
        const item = getPlayerItem(selectedItemI);

        vendorMessage = {
          body: `這件「${t(item.name)}」我出 ${
            item.price * ITEM_SHOP_SELL_MULTIPLIER
          } 枚金幣收購，您看如何？`,
          confirm: {
            yes: () => {
              sellItem(selectedItemI);
              hasSold.current = true;

              if (getPlayerItems().length) {
                back();
              } else {
                reset();
              }
            },
            no: () => {
              setSelectedItemI(undefined);
              back();
            },
          },
        };

        children = <ItemShopItemBox item={item} />;
      }
    }
  }

  return (
    <BuildingWrapper
      buildingId="10"
      vendorMessageBox={vendorMessage}
      menu={menu}
      menu2={menu2}
    >
      {children}
    </BuildingWrapper>
  );
}
