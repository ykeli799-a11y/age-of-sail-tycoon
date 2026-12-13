import type { Port } from './models';

export interface RouteDemand {
  passengers: number;
  cargo: number;
}

/** Initial transparent demand model; coefficients are provisional balancing values. */
export function estimateRouteDemand(origin: Port, destination: Port): RouteDemand {
  const passengers = Math.max(0, Math.round((origin.population / 1000) * (destination.tourism / 100)));
  const cargo = Math.max(0, Math.round((origin.industry / 100) * (destination.industry / 100) * 0.08));
  return { passengers, cargo };
}
