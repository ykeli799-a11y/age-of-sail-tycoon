import { shipData, shipWindFactorMap } from '../../data/shipData';
import { getHeadingWindDelta, hasOars } from './worldUtils';
import type { Velocity } from '../../state/state';
import type { Ship } from './fleets';
import { Sailor } from '../../data/sailorData';

/*
  In contrast to the original game, we do not round down during each step of
  the calculation.

  An oversight in the game is that your ship will continue moving faster as
  the headwind gets stronger. Also, if wind speed is 0, wind direction still
  matters when calculating the speed of a ship with oars.

  Consider imposing a heavier penalty sailing into the wind, if the gameplay
  doesn’t get tedious.

  It’s also worth looking into requiring higher sailor stats to handle
  end-game ships so mid-tier ships have their uses outside exploration.
 */
const getShipSpeed = (
  ship: Pick<Ship, 'id' | 'crew' | 'cargo'>,
  sailor: Pick<Sailor, 'navigationLevel' | 'stats'>,
  heading: number,
  wind: Velocity,
) => {
  const { power, tacking, sailType, minimumCrew, capacity } = shipData[ship.id];
  const directionDelta = getHeadingWindDelta(heading, wind.direction);
  const shipWindFactor = shipWindFactorMap[sailType][directionDelta];

  /*
   TODO if wind speed = 0 as a mechanic is introduced,
    ships with oars should count as having 2 wind speed
   */
  const windSpeed = hasOars(ship.id) ? Math.max(3, wind.speed) : wind.speed;

  const propulsionFactor = (power * shipWindFactor * windSpeed) / 150;

  const { crew } = ship;

  // in the absence of game features, we’ll assume the entire crew is assigned to navigation
  const navCrew = crew;
  const navigationCrewFactor = Math.min(1, navCrew / minimumCrew);

  const capacityUsed =
    ship.cargo.reduce((total, { quantity }) => total + quantity, 0) + crew;
  const cargoFactor = Math.min(1.5, 1.8 - capacityUsed / capacity);

  // Navigation skill is a modest efficiency bonus, not a 1x-per-level speed multiplier.
  // Keep the curve bounded so veteran captains cannot turn starter ships into racers.
  const navigationLevelFactor = 1 + Math.min(30, Math.max(0, sailor.navigationLevel)) / 100;

  const isHeadwindOrSideHeadWind = directionDelta >= 3;
  const tackingFactor = isHeadwindOrSideHeadWind ? tacking / 100 : 1;

  const baseSpeed = Math.min(
    30,
    propulsionFactor *
      navigationCrewFactor *
      cargoFactor *
      navigationLevelFactor,
  );

  // Apply captain and handling modifiers before the final hull-speed ceiling.
  return Math.min(30, (baseSpeed * tackingFactor * sailor.stats.seamanship) / 75);
};

export default getShipSpeed;
