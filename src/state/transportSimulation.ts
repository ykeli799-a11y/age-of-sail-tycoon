/**
 * Shared, deterministic transport economy used by player and AI companies.
 * One call resolves one 90-day quarter; no real-time sailing or legacy market state.
 */

export const TRANSPORT_QUARTER_DAYS = 90;
export const PASSENGER_CAPACITY_UNITS = 4;

export interface TransportCity {
  id: string;
  passengerDemand: number;
  freightDemand: number;
  passengerFarePerPerson: number;
  freightFarePerUnit: number;
  demandMultiplier?: number;
  economy?: number;
  industry?: number;
}

export interface TransportShip {
  id: string;
  capacity: number;
  speedKnots: number;
  operatingCostPerNauticalMile: number;
  durability?: number;
  weapons?: number;
  eventLossOnboard?: number;
  eventNameOnboard?: string;
  currentCityId?: string;
  destinationCityId?: string;
  targetCityId?: string;
  daysRemaining?: number;
  designId?: string;
  passengersOnboard?: number;
  freightOnboard?: number;
  passengerFareOnboard?: number;
  freightFareOnboard?: number;
  operatingCostOnboard?: number;
}

export interface TransportCompany {
  id: string;
  name: string;
  homeCityId: string;
  destinationCityId?: string;
  cash: number;
  ships: TransportShip[];
}

export interface TransportLegReport {
  shipId: string;
  fromCityId: string;
  toCityId: string;
  distanceNauticalMiles: number;
  travelDays: number;
  completedRoundTrip: boolean;
  eventLoss: number;
  eventName?: string;
  passengers: number;
  freightUnits: number;
  passengerRevenue: number;
  freightRevenue: number;
  revenue: number;
  operatingCost: number;
  profit: number;
}

export interface TransportCompanyQuarterReport {
  companyId: string;
  companyName: string;
  completedRoundTrips: number;
  completedLegs: number;
  passengers: number;
  freightUnits: number;
  passengersInTransit: number;
  freightInTransit: number;
  eventLoss: number;
  passengerRevenue: number;
  freightRevenue: number;
  revenue: number;
  operatingCost: number;
  profit: number;
  closingCash: number;
  shipsAtSea: number;
  legs: TransportLegReport[];
}

export interface TransportQuarterResult {
  companies: TransportCompany[];
  reports: TransportCompanyQuarterReport[];
  remainingRouteDemand: Record<string, { passengers: number; freight: number }>;
  routeDemandServed: Record<string, { passengers: number; freight: number }>;
}

export interface TransportRouteDemandHistoryEntry {
  consecutiveQuarters: number;
  lastServedQuarter: number;
}

export type TransportRouteDemandHistory = Record<string, TransportRouteDemandHistoryEntry>;

/** Repeated quarterly service gradually saturates a directed route market. */
export const getRouteDemandHistoryMultiplier = (
  history: TransportRouteDemandHistory,
  routeKey: string,
  quarter: number,
): number => {
  const entry = history[routeKey];
  if (!entry || entry.lastServedQuarter !== quarter - 1) return 1;
  return Math.max(0.65, 1 - Math.max(0, entry.consecutiveQuarters) * 0.05);
};

/** Record demand actually reserved at departure, including voyages still at sea. */
export const updateRouteDemandHistory = (
  history: TransportRouteDemandHistory,
  served: Record<string, { passengers: number; freight: number }>,
  quarter: number,
): TransportRouteDemandHistory => {
  const next = { ...history };
  Object.entries(served).forEach(([routeKey, demand]) => {
    if (demand.passengers <= 0 && demand.freight <= 0) return;
    const previous = next[routeKey];
    const consecutiveQuarters = previous?.lastServedQuarter === quarter - 1
      ? previous.consecutiveQuarters + 1
      : 1;
    next[routeKey] = { consecutiveQuarters, lastServedQuarter: quarter };
  });
  return next;
};

export interface TransportRouteDemand {
  passengers: number;
  freight: number;
}

export interface TransportRouteFares {
  passengerFarePerPerson: number;
  freightFarePerUnit: number;
}

export interface TransportHazard {
  name: string;
  type: 'combat' | 'weather';
  probability: number;
  lossRate: number;
}

export interface TransportSimulationOptions {
  getHazard?: (
    company: TransportCompany,
    ship: TransportShip,
    fromCity: TransportCity,
    toCity: TransportCity,
  ) => TransportHazard | undefined;
  random?: () => number;
  getRouteDemand?: (
    fromCity: TransportCity,
    toCity: TransportCity,
  ) => TransportRouteDemand;
  getRouteFares?: (
    company: TransportCompany,
    ship: TransportShip,
    fromCity: TransportCity,
    toCity: TransportCity,
    distanceNauticalMiles: number,
  ) => TransportRouteFares;
  getOperatingCost?: (
    company: TransportCompany,
    ship: TransportShip,
    fromCity: TransportCity,
    toCity: TransportCity,
    distanceNauticalMiles: number,
    passengers: number,
    freightUnits: number,
  ) => number;
}

export type SeaDistanceLookup = (fromCityId: string, toCityId: string) => number | undefined;

const safeNonNegative = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

/** Operating cost scales with occupied hold space: one passenger uses four freight units. */
export const getTransportOperatingCost = (
  distanceNauticalMiles: number,
  passengers: number,
  freightUnits: number,
): number => {
  const distanceInMapUnits = safeNonNegative(distanceNauticalMiles) / 10;
  const equivalentPassengerLoad =
    safeNonNegative(passengers) + safeNonNegative(freightUnits) / PASSENGER_CAPACITY_UNITS;
  return distanceInMapUnits * equivalentPassengerLoad * 0.03;
};

export const getTransportTravelDays = (
  distanceNauticalMiles: number,
  speedKnots: number,
): number => {
  if (
    !Number.isFinite(distanceNauticalMiles) ||
    distanceNauticalMiles <= 0 ||
    !Number.isFinite(speedKnots) ||
    speedKnots <= 0
  ) return Number.POSITIVE_INFINITY;

  return Math.max(1, Math.ceil(distanceNauticalMiles / (speedKnots * 24)));
};

/**
 * Runs every company through the same rules. City demand is a shared pool,
 * so player and AI dispatches compete for the same available passengers/cargo.
 * A ship alternates between its company base and its assigned destination and
 * can complete as many legs/round trips as fit inside the quarter.
 */
export const simulateTransportQuarter = (
  companies: readonly TransportCompany[],
  cities: readonly TransportCity[],
  getSeaDistance: SeaDistanceLookup,
  quarterDays = TRANSPORT_QUARTER_DAYS,
  options: TransportSimulationOptions = {},
): TransportQuarterResult => {
  if (!Number.isFinite(quarterDays) || quarterDays < 0) {
    throw new Error('Quarter length must be a non-negative number of days.');
  }

  const cityById = new Map(cities.map((city) => [city.id, city]));
  // Demand belongs to a directed city pair, not to a whole city. This prevents
  // a route to one destination from consuming demand for every other destination.
  const remainingRouteDemand: TransportQuarterResult['remainingRouteDemand'] = {};
  const routeDemandServed: TransportQuarterResult['routeDemandServed'] = {};
  const getRouteDemand = (fromCity: TransportCity, toCity: TransportCity) => {
    const key = `${fromCity.id}:${toCity.id}`;
    if (!remainingRouteDemand[key]) {
      const eventMultiplier = Math.sqrt(
        safeNonNegative(fromCity.demandMultiplier ?? 1) *
        safeNonNegative(toCity.demandMultiplier ?? 1),
      );
      const routeDemand = options.getRouteDemand?.(fromCity, toCity) ?? {
        passengers: Math.ceil(
          Math.max(0, (safeNonNegative(fromCity.passengerDemand) + safeNonNegative(toCity.passengerDemand)) / 2) * eventMultiplier,
        ),
        freight: Math.ceil(
          Math.max(0, (safeNonNegative(fromCity.freightDemand) + safeNonNegative(toCity.freightDemand)) / 2) * eventMultiplier,
        ),
      };
      remainingRouteDemand[key] = {
        passengers: Math.floor(safeNonNegative(routeDemand.passengers)),
        freight: Math.floor(safeNonNegative(routeDemand.freight)),
      };
    }
    return remainingRouteDemand[key];
  };

  const nextCompanies = companies.map((company) => ({
    ...company,
    ships: company.ships.map((ship) => ({ ...ship })),
  }));
  const reports: TransportCompanyQuarterReport[] = [];

  // Stable ordering makes a saved quarter reproducible and debuggable.
  nextCompanies.forEach((company) => {
    const report: TransportCompanyQuarterReport = {
      companyId: company.id,
      companyName: company.name,
      completedRoundTrips: 0,
      completedLegs: 0,
      passengers: 0,
      freightUnits: 0,
      passengersInTransit: 0,
      freightInTransit: 0,
      eventLoss: 0,
      passengerRevenue: 0,
      freightRevenue: 0,
      revenue: 0,
      operatingCost: 0,
      profit: 0,
      closingCash: company.cash,
      shipsAtSea: 0,
      legs: [],
    };

    company.ships.forEach((ship) => {
      const assignedDestinationId = ship.destinationCityId ?? company.destinationCityId;
      if (
        !cityById.has(company.homeCityId) ||
        !assignedDestinationId ||
        !cityById.has(assignedDestinationId) ||
        company.homeCityId === assignedDestinationId ||
        safeNonNegative(ship.capacity) <= 0 ||
        safeNonNegative(ship.speedKnots) <= 0
      ) return;

      let currentCityId = ship.currentCityId ?? company.homeCityId;
      let targetCityId = ship.targetCityId ?? (
        currentCityId === company.homeCityId
          ? assignedDestinationId
          : company.homeCityId
      );
      let daysRemaining = safeNonNegative(ship.daysRemaining ?? 0);
      let daysAvailable = quarterDays;

      while (daysAvailable > 0) {
        const fromCity = cityById.get(currentCityId);
        const toCity = cityById.get(targetCityId);
        const distance = getSeaDistance(currentCityId, targetCityId);
        if (
          !fromCity ||
          !toCity ||
          !Number.isFinite(distance) ||
          (distance ?? 0) <= 0
        ) break;

        const travelDays = getTransportTravelDays(distance as number, ship.speedKnots);
        if (!Number.isFinite(travelDays)) break;
        const legDays = daysRemaining > 0 ? daysRemaining : travelDays;

        // Load and reserve demand when the ship departs, even if the leg will
        // continue into the next quarter. Persist the onboard values so a
        // saved voyage cannot consume the same passengers or freight twice.
        if (
          ship.passengersOnboard === undefined ||
          ship.freightOnboard === undefined ||
          ship.passengerFareOnboard === undefined ||
          ship.freightFareOnboard === undefined ||
          ship.operatingCostOnboard === undefined
        ) {
          const isRepositioning =
            targetCityId === company.homeCityId &&
            currentCityId !== assignedDestinationId;

          if (isRepositioning) {
            // A ship purchased or left in another port must first reach its
            // company's registered base. It cannot collect route revenue on
            // this empty positioning leg.
            ship.passengersOnboard = 0;
            ship.freightOnboard = 0;
            ship.passengerFareOnboard = 0;
            ship.freightFareOnboard = 0;
            ship.operatingCostOnboard = 0;
          } else {
            const demand = getRouteDemand(fromCity, toCity);
            const passengerCount = Math.min(
              demand.passengers,
              Math.floor(ship.capacity / PASSENGER_CAPACITY_UNITS),
            );
            const freightUnits = Math.min(
              demand.freight,
              Math.max(0, ship.capacity - passengerCount * PASSENGER_CAPACITY_UNITS),
            );
            demand.passengers -= passengerCount;
            demand.freight -= freightUnits;
            const served = routeDemandServed[`${fromCity.id}:${toCity.id}`] ?? { passengers: 0, freight: 0 };
            served.passengers += passengerCount;
            served.freight += freightUnits;
            routeDemandServed[`${fromCity.id}:${toCity.id}`] = served;

            const fareDistance = getSeaDistance(company.homeCityId, assignedDestinationId) ?? distance;
            const pricingDistance = fareDistance ?? distance ?? 0;
            // Keep the established fare bands, but always measure from this
            // operator's registered home city rather than the ship's current port.
            const distanceFactor = pricingDistance <= 250
              ? 1
              : pricingDistance <= 600
                ? 1.5
                : pricingDistance <= 1200
                  ? 2.2
                  : 3;
            const fareQuote = options.getRouteFares?.(
              company,
              ship,
              fromCity,
              toCity,
              distance as number,
            );
            ship.passengersOnboard = passengerCount;
            ship.freightOnboard = freightUnits;
            ship.passengerFareOnboard = fareQuote?.passengerFarePerPerson ??
              fromCity.passengerFarePerPerson * distanceFactor;
            ship.freightFareOnboard = fareQuote?.freightFarePerUnit ??
              fromCity.freightFarePerUnit * distanceFactor;
            ship.operatingCostOnboard = safeNonNegative(
              options.getOperatingCost?.(
                company,
                ship,
                fromCity,
                toCity,
                distance as number,
                passengerCount,
                freightUnits,
              ) ?? (distance as number) * safeNonNegative(ship.operatingCostPerNauticalMile),
            );
          }
        }

        if (ship.eventLossOnboard === undefined) {
          ship.eventLossOnboard = 0;
          ship.eventNameOnboard = undefined;
          const hazard = options.getHazard?.(company, ship, fromCity, toCity);
          if (hazard) {
            const durability = Math.min(100, safeNonNegative(ship.durability ?? 50));
            const weapons = Math.min(40, safeNonNegative(ship.weapons ?? 0));
            const combatProtection = hazard.type === 'combat'
              ? 1 - Math.min(0.7, (weapons / 40) * 0.7)
              : 1 - Math.min(0.5, (durability / 100) * 0.5);
            const probability = Math.max(
              0,
              Math.min(1, safeNonNegative(hazard.probability) * combatProtection),
            );
            const roll = options.random?.() ?? Math.random();
            if (roll < probability) {
              const durabilityProtection = 1 - Math.min(0.65, (durability / 100) * 0.65);
              const weaponsProtection = hazard.type === 'combat'
                ? 1 - Math.min(0.65, (weapons / 40) * 0.65)
                : 1;
              const lossRate = Math.max(
                0,
                Math.min(0.5, safeNonNegative(hazard.lossRate) * durabilityProtection * weaponsProtection),
              );
              const passengerLoss = Math.min(
                Math.floor(safeNonNegative(ship.passengersOnboard)),
                Math.ceil(safeNonNegative(ship.passengersOnboard) * lossRate),
              );
              const freightLoss = Math.min(
                Math.floor(safeNonNegative(ship.freightOnboard)),
                Math.ceil(safeNonNegative(ship.freightOnboard) * lossRate),
              );
              ship.passengersOnboard = Math.max(0, safeNonNegative(ship.passengersOnboard) - passengerLoss);
              ship.freightOnboard = Math.max(0, safeNonNegative(ship.freightOnboard) - freightLoss);
              ship.eventLossOnboard =
                passengerLoss * safeNonNegative(ship.passengerFareOnboard) +
                freightLoss * safeNonNegative(ship.freightFareOnboard);
              ship.eventNameOnboard = hazard.name;
            }
          }
        }

        if (legDays > daysAvailable) {
          daysRemaining = legDays - daysAvailable;
          daysAvailable = 0;
          break;
        }

        const passengerCount = Math.floor(safeNonNegative(ship.passengersOnboard));
        const freightUnits = Math.floor(safeNonNegative(ship.freightOnboard));
        const passengerRevenue = Math.round(
          passengerCount * safeNonNegative(ship.passengerFareOnboard),
        );
        const freightRevenue = Math.round(
          freightUnits * safeNonNegative(ship.freightFareOnboard),
        );
        const revenue = passengerRevenue + freightRevenue;
        const operatingCost = Math.round(safeNonNegative(ship.operatingCostOnboard));
        const eventLoss = Math.round(safeNonNegative(ship.eventLossOnboard ?? 0));
        const eventName = ship.eventNameOnboard;
        const profit = revenue - operatingCost;

        const completedRoundTrip =
          targetCityId === company.homeCityId &&
          currentCityId === assignedDestinationId;
        report.legs.push({
          shipId: ship.id,
          fromCityId: currentCityId,
          toCityId: targetCityId,
          distanceNauticalMiles: distance as number,
          travelDays: legDays,
          completedRoundTrip,
          eventLoss,
          ...(eventName ? { eventName } : {}),
          passengers: passengerCount,
          freightUnits,
          passengerRevenue,
          freightRevenue,
          revenue,
          operatingCost,
          profit,
        });
        report.completedLegs += 1;
        report.passengers += passengerCount;
        report.freightUnits += freightUnits;
        report.passengerRevenue += passengerRevenue;
        report.freightRevenue += freightRevenue;
        report.revenue += revenue;
        report.operatingCost += operatingCost;
        report.eventLoss += eventLoss;
        company.cash += profit;
        ship.passengersOnboard = undefined;
        ship.freightOnboard = undefined;
        ship.passengerFareOnboard = undefined;
        ship.freightFareOnboard = undefined;
        ship.operatingCostOnboard = undefined;
        ship.eventLossOnboard = undefined;
        ship.eventNameOnboard = undefined;
        daysAvailable -= legDays;
        daysRemaining = 0;
        currentCityId = targetCityId;

        if (completedRoundTrip) {
          report.completedRoundTrips += 1;
        }
        if (currentCityId === company.homeCityId) {
          targetCityId = assignedDestinationId;
        } else {
          targetCityId = company.homeCityId;
        }
      }

      ship.currentCityId = currentCityId;
      ship.targetCityId = targetCityId;
      ship.daysRemaining = daysRemaining;
      report.passengersInTransit += Math.floor(safeNonNegative(ship.passengersOnboard ?? 0));
      report.freightInTransit += Math.floor(safeNonNegative(ship.freightOnboard ?? 0));
      if (daysRemaining > 0) report.shipsAtSea += 1;
      // An idle ship remains where its last leg ended; it is not teleported.
    });

    report.profit = report.revenue - report.operatingCost;
    report.closingCash = company.cash;
    reports.push(report);
  });

  return { companies: nextCompanies, reports, remainingRouteDemand, routeDemandServed };
};
