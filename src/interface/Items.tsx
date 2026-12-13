import { useState } from 'react';

import { getPlayerItems } from '../state/selectors';
import { itemData } from '../data/itemData';
import MessageBox from './common/MessageBox';
import ItemInfo from './common/ItemInfo';
import Menu from './common/Menu';
import { t } from '../i18n/zhHant';

export default function Items() {
  const items = getPlayerItems();

  const [selectedI, setSelectedI] = useState(0);

  if (!items.length) {
    return (
      <MessageBox>
        <div className="text-2xl px-4 py-2 text-black w-64">
          目前沒有任何道具。
        </div>
      </MessageBox>
    );
  }

  const { id } = items[selectedI] || {};

  return (
    <MessageBox>
      <div className="flex">
        <div className="w-[280px]">
          <Menu
            options={items.map(({ name }, i) => ({
              label: t(name),
              value: i,
            }))}
            onSelect={() => {}}
            onActiveIndex={setSelectedI}
          />
        </div>
        <div className="relative w-[736px] h-[304px]">
          <ItemInfo item={itemData[id]} />
        </div>
      </div>
    </MessageBox>
  );
}
