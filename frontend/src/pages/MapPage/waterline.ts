import type { Copy } from '../../i18n';

export type VehicleKey = 'moto' | 'car' | 'tuk' | 'walk';

export const MODE_KEYS: VehicleKey[] = ['moto', 'car', 'tuk', 'walk'];

/**
 * Real-world heights (cm) calibrated directly to each SVG silhouette's exact
 * pixel anatomy on the y=92 road baseline (80px = maxCm).
 */
export const VEHICLE_SPECS: Record<VehicleKey, { maxCm: number; marks: [number, number, number] }> = {
  moto: { maxCm: 112, marks: [18, 35, 80] },
  car: { maxCm: 138, marks: [28, 52, 75] },
  tuk: { maxCm: 148, marks: [25, 40, 62] },
  walk: { maxCm: 175, marks: [14, 42, 78] },
};

export const vehicleOf = (mode: number): VehicleKey => MODE_KEYS[mode] ?? 'moto';

/** How many of the vehicle's marks (hub, exhaust, seat...) the water reaches. */
export function marksReached(depthCm: number, mode: number): number {
  return VEHICLE_SPECS[vehicleOf(mode)].marks.filter((cm) => depthCm >= cm).length;
}

/** Name of the highest mark the water reaches, or null when it reaches none. */
export function highestPartReached(copy: Copy, depthCm: number, mode: number): string | null {
  const reached = marksReached(depthCm, mode);
  return reached > 0 ? copy.parts[vehicleOf(mode)][reached - 1] : null;
}

/** One sentence that places the water against the vehicle, e.g. "Over your wheel hub, just under the exhaust". */
export function waterlineSentence(copy: Copy, depthCm: number, mode: number): string {
  if (depthCm < 1) return copy.lineNone;
  const vehicle = vehicleOf(mode);
  const { marks } = VEHICLE_SPECS[vehicle];
  const parts = copy.parts[vehicle];
  const reached = marksReached(depthCm, mode);
  if (reached === 0) return copy.lineUnder(parts[0]);
  if (reached === marks.length) return copy.lineOver(parts[marks.length - 1]);
  return copy.lineBetween(parts[reached - 1], parts[reached], marks[reached] - depthCm <= 5);
}
