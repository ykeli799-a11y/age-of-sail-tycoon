import MessageBox from '../../common/MessageBox';
import { Provisions } from '../../../game/world/fleets';
import { getAvailableSpace } from '../../../state/selectorsFleet';
import { provisionCost, supplyShip } from '../../../state/actionsPort';
import InputNumber from '../../common/InputNumber';

export type ShipProvision = {
  shipNumber: number;
  provision: Provisions;
};

interface Props {
  shipProvision: ShipProvision;
  onComplete: () => void;
  onCancel: () => void;
}

export default function HarborSupplyInput({
  shipProvision,
  onComplete,
  onCancel,
}: Props) {
  const { shipNumber, provision } = shipProvision;

  const availableSpace = getAvailableSpace(shipNumber);

  return (
    <div className="absolute bottom-[80px] left-[80px]">
      <MessageBox>
        <div className="w-[400px] px-4 py-2 text-2xl">
          {provision === 'water' &&
            '水不收費。要裝載多少桶？'}
          {provision === 'food' &&
            `每桶食物要 ${provisionCost[provision]} 枚金幣。要購買多少桶？`}
          {provision === 'lumber' &&
            `每根木材要 ${provisionCost[provision]} 枚金幣。要購買多少根？`}
          {provision === 'shot' &&
            `每桶砲彈要 ${provisionCost[provision]} 枚金幣。要購買多少桶？`}{' '}
          <InputNumber
            limit={availableSpace}
            onComplete={(quantity) => {
              supplyShip(shipNumber, provision, quantity);
              onComplete();
            }}
            onCancel={onCancel}
            inlined
          />
        </div>
      </MessageBox>
    </div>
  );
}
