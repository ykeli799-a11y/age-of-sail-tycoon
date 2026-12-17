import state, { saveState } from './state';
import { regularPorts } from '../data/portData';
import updateInterface from './updateInterface';

export const SUBSIDIARY_CATALOG = {
  hotel: { name: '港口旅館', purchasePrice: 60000, quarterlyCost: 1200, description: '目的城市旅客需求 +15%。' },
  passengerOffice: { name: '旅客代理處', purchasePrice: 45000, quarterlyCost: 900, description: '該城市出發的客運票價 +8%。' },
  freightWarehouse: { name: '貨運倉庫', purchasePrice: 50000, quarterlyCost: 1000, description: '該城市出發的貨運需求 +15%。' },
} as const;

export type SubsidiaryType = keyof typeof SUBSIDIARY_CATALOG;

export const getSubsidiaryAtPort = (portId: string, type: SubsidiaryType) =>
  state.subsidiaries.find((asset) => asset.portId === portId && asset.type === type);

export const purchaseSubsidiary = (portId: string, type: SubsidiaryType): boolean => {
  const port = regularPorts[Number(portId) - 1];
  const offer = SUBSIDIARY_CATALOG[type];
  if (!port || !offer || state.gold < offer.purchasePrice || getSubsidiaryAtPort(portId, type)) return false;
  const quarter = Math.floor(state.timePassed / (90 * 1440)) + 1;
  state.gold -= offer.purchasePrice;
  state.subsidiaries.push({
    id: type + '-' + portId,
    type,
    portId,
    purchasePrice: offer.purchasePrice,
    quarterlyCost: offer.quarterlyCost,
    foundedQuarter: quarter,
  });
  saveState();
  updateInterface.general({ portId: state.portId, buildingId: state.buildingId, timePassed: state.timePassed, gold: state.gold });
  return true;
};

export const sellSubsidiary = (id: string): boolean => {
  const index = state.subsidiaries.findIndex((asset) => asset.id === id);
  if (index < 0) return false;
  const asset = state.subsidiaries[index];
  const resaleValue = Math.round(asset.purchasePrice * 0.6);
  state.subsidiaries.splice(index, 1);
  state.gold += resaleValue;
  saveState();
  updateInterface.general({ portId: state.portId, buildingId: state.buildingId, timePassed: state.timePassed, gold: state.gold });
  return true;
};

export const settleSubsidiaryQuarterlyCosts = (): number => {
  const total = state.subsidiaries.reduce((sum, asset) => sum + asset.quarterlyCost, 0);
  const paid = Math.min(Math.max(0, state.gold), total);
  state.gold -= paid;
  return paid;
};

export const getSubsidiaryPassengerDemandMultiplier = (destinationPortId: string): number =>
  state.subsidiaries.some((asset) => asset.type === 'hotel' && asset.portId === destinationPortId) ? 1.15 : 1;

export const getSubsidiaryPassengerFareMultiplier = (originPortId: string): number =>
  state.subsidiaries.some((asset) => asset.type === 'passengerOffice' && asset.portId === originPortId) ? 1.08 : 1;

export const getSubsidiaryFreightDemandMultiplier = (originPortId: string): number =>
  state.subsidiaries.some((asset) => asset.type === 'freightWarehouse' && asset.portId === originPortId) ? 1.15 : 1;
