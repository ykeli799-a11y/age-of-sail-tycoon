import { shipData } from './shipData';

export interface ShipyardRequirements {
  industry: number;
  economy: number;
}

/**
 * Industrial demand reuses the original ship data requirement.
 * Commercial demand scales with both industrial complexity and hull price,
 * so advanced and expensive vessels need a stronger trading economy too.
 */
export const getShipyardRequirements = (shipId: string): ShipyardRequirements => {
  const ship = shipData[shipId];
  if (!ship) throw new Error(`Unknown ship type: ${shipId}`);

  return {
    industry: ship.industryRequirement,
    economy: Math.min(
      1000,
      Math.max(100, Math.round(ship.industryRequirement * 0.55 + ship.basePrice / 500)),
    ),
  };
};

export const canBuildShip = (
  shipId: string,
  port: { industry: number; economy: number },
) => {
  const required = getShipyardRequirements(shipId);
  return port.industry >= required.industry && port.economy >= required.economy;
};
