import type { Ship } from './fleets';
import { getShipCapabilities, type ShipRole } from './shipCapabilities';

export interface ConvoyMember {
  shipNumber: number;
  ship: Ship;
}

export interface ConvoyProfile {
  shipNumbers: number[];
  shipCount: number;
  cargoCapacity: number;
  maximumGuns: number;
  maximumRouteLength: number;
  limitingShipNumber: number;
  roles: Record<ShipRole, number>;
}

/**
 * A convoy is physically limited by its least capable member:
 * the shortest-range hull sets the route limit and the slowest ship
 * sets the formation's movement speed.
 */
export const getConvoyProfile = (members: ConvoyMember[]): ConvoyProfile | null => {
  if (members.length < 2) return null;

  const shipNumbers = members.map(({ shipNumber }) => shipNumber);
  if (
    shipNumbers.some((number) => !Number.isInteger(number) || number < 0) ||
    new Set(shipNumbers).size !== shipNumbers.length
  ) {
    return null;
  }

  const roles: Record<ShipRole, number> = {
    coastal: 0,
    merchant: 0,
    warship: 0,
    explorer: 0,
  };

  let cargoCapacity = 0;
  let maximumGuns = 0;
  let maximumRouteLength = Number.POSITIVE_INFINITY;
  let limitingShipNumber = members[0].shipNumber;

  members.forEach(({ shipNumber, ship }) => {
    const capabilities = getShipCapabilities(ship.id);
    roles[capabilities.role] += 1;
    cargoCapacity += capabilities.cargoCapacity;
    maximumGuns += capabilities.maximumGuns;

    if (capabilities.maximumRouteLength < maximumRouteLength) {
      maximumRouteLength = capabilities.maximumRouteLength;
      limitingShipNumber = shipNumber;
    }
  });

  if (!Number.isFinite(maximumRouteLength) || maximumRouteLength <= 0) return null;

  return {
    shipNumbers,
    shipCount: members.length,
    cargoCapacity,
    maximumGuns,
    maximumRouteLength,
    limitingShipNumber,
    roles,
  };
};

export const canConvoySailRoute = (
  members: ConvoyMember[],
  routeLength: number,
): boolean => {
  const profile = getConvoyProfile(members);
  return Boolean(
    profile &&
    Number.isFinite(routeLength) &&
    routeLength > 0 &&
    routeLength <= profile.maximumRouteLength,
  );
};

/** The formation advances at its slowest member's current sailing speed. */
export const getConvoyMovementSpeed = (memberSpeeds: number[]): number => {
  if (
    memberSpeeds.length < 2 ||
    memberSpeeds.some((speed) => !Number.isFinite(speed) || speed <= 0)
  ) {
    return 0;
  }
  return Math.min(...memberSpeeds);
};
