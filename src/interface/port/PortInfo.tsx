import {
  getRegionOrIfSupplyPort,
  getPortData,
} from '../../game/port/portUtils';
import { t } from '../../i18n/zhHant';

interface Props {
  portId: string;
}

// TODO Investments
export default function PortInfo({ portId }: Props) {
  const port = getPortData(portId);

  let economy = 0;
  let industry = 0;

  if (!port.isSupplyPort) {
    ({ economy, industry } = port);
  }

  const { name } = port;

  return (
    <div className="p-5">
      <div className="text-2xl font-bold whitespace-nowrap" >{t(name)}</div>
      <div className="mb-20">{t(getRegionOrIfSupplyPort(portId))}</div>
      <div className="text-sm">商業度</div>
      <div className="mb-4 text-right text-xl">{economy}</div>
      <div className="text-sm">商業投資</div>
      <div className="mb-4 text-right text-xl">{economy}</div>
      <div className="text-sm">工業度</div>
      <div className="mb-4 text-right text-xl">{industry}</div>
      <div className="text-sm">工業投資</div>
      <div className="mb-4 text-right text-xl">{industry}</div>
      <div className="text-sm">物價指數</div>
      <div className="mb-4 text-right text-xl">100%</div>
    </div>
  );
}
