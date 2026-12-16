import { RAIN_CELLS, spots } from '../data/floodSpots';
import { HOME, SHICON, places, shelters } from '../data/places';
import { ROUTES } from '../data/routes';
import type { PlaceRecord, Ref } from '../types';

/**
 * The dashboard's source of places, flood forecasts, and routes. It returns the
 * bundled demo data today; a backend client (/predict-risk, /dry-route) replaces
 * these exports later without changing the dashboard.
 */
export { HOME, RAIN_CELLS, ROUTES, SHICON, places, shelters, spots };

/** Resolves a { kind, i } reference to its place, shelter, or flood spot. */
export const resolveRecord = (ref: Ref): PlaceRecord =>
  ref.kind === 'p' ? places[ref.i] : ref.kind === 'h' ? shelters[ref.i] : spots[ref.i];
