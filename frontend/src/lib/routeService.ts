import type { LatLng, PlaceRecord, Ref, RouteKind, RouteModel, RouteSet, FloodSpot } from '../types';
import { distanceMeters, distanceToPathMeters, pathLengthKm } from './geometry';

const MODE_MULTIPLIER = [1, 1.3, 1.2, 3.6];
const FLOOD_HIT_RADIUS_M = 260;

interface RouteServiceOptions {
  home: LatLng;
  routes: Record<string, RouteSet>;
  floodSpots: FloodSpot[];
  resolve: (ref: Ref) => PlaceRecord;
}

/**
 * Builds the fast and dry route for a destination from the bundled
 * street-following geometry, and scores them against the flood forecast.
 * A backend can later replace the bundled `routes` with live results.
 */
export function createRouteService({ home, routes, floodSpots, resolve }: RouteServiceOptions) {
  const hits = (path: LatLng[]) =>
    floodSpots
      .map((_, index) => index)
      .filter((index) => distanceToPathMeters(floodSpots[index].p, path) < FLOOD_HIT_RADIUS_M);

  function buildRoute(reference: Ref): RouteModel {
    const key = reference.kind + reference.i;
    const target = resolve(reference).p;
    const source = routes[key];
    let fast: LatLng[];
    let dry: LatLng[];
    if (source) {
      fast = source.fast.map((point) => [...point] as LatLng);
      dry = source.dry.map((point) => [...point] as LatLng);
    } else {
      /* Uncatalogued destination: follow the closest known route, then take the
         direct last leg. All shipped places have precomputed routes. */
      const nearest = (kind: RouteKind): LatLng[] => {
        let best: { distance: number; path: LatLng[] } | null = null;
        Object.values(routes).forEach((route) =>
          route[kind].forEach((point, index) => {
            const distance = distanceMeters(point, target);
            if (!best || distance < best.distance) best = { distance, path: route[kind].slice(0, index + 1) };
          }),
        );
        return [...(best as { path: LatLng[] } | null)!.path, target];
      };
      fast = nearest('fast');
      dry = nearest('dry');
    }
    if (fast.length < 2) fast = [home, [home[0] + 0.0001, home[1]]];
    if (dry.length < 2) dry = [home, [home[0] + 0.0001, home[1]]];
    return { fast, dry, fk: pathLengthKm(fast), dk: pathLengthKm(dry), hitF: hits(fast), hitD: hits(dry) };
  }

  function eta(route: RouteModel, kind: RouteKind, step: number, mode: number): number {
    const flooded =
      kind === 'fast'
        ? route.hitF.reduce((sum, i) => sum + floodSpots[i].d[step], 0)
        : route.hitD.reduce((sum, i) => sum + floodSpots[i].d[step], 0) * 0.2;
    const distance = kind === 'fast' ? route.fk : route.dk;
    return Math.max(2, Math.round((distance * 2.7 + 2 + flooded * 0.32) * MODE_MULTIPLIER[mode]));
  }

  function maxWater(route: RouteModel, kind: RouteKind, step: number): number {
    const spotIndexes = kind === 'fast' ? route.hitF : route.hitD;
    return spotIndexes.length ? Math.max(...spotIndexes.map((i) => floodSpots[i].d[step])) : 0;
  }

  return { buildRoute, eta, maxWater };
}

export type RouteService = ReturnType<typeof createRouteService>;
