import type { LatLng, PathData, Position } from '../types';

/** Planar approximations good enough for city-scale distances in Phnom Penh. */
const M_PER_DEG_LNG = 109080;
const M_PER_DEG_LAT = 110600;

export const distanceMeters = ([latA, lngA]: LatLng, [latB, lngB]: LatLng): number =>
  Math.hypot((lngB - lngA) * M_PER_DEG_LNG, (latB - latA) * M_PER_DEG_LAT);

export function pathLengthKm(path: LatLng[]): number {
  let meters = 0;
  for (let i = 1; i < path.length; i += 1) meters += distanceMeters(path[i - 1], path[i]);
  return meters / 1000;
}

function segmentDistance(point: LatLng, a: LatLng, b: LatLng): number {
  const ax = a[1] * M_PER_DEG_LNG;
  const ay = a[0] * M_PER_DEG_LAT;
  const dx = b[1] * M_PER_DEG_LNG - ax;
  const dy = b[0] * M_PER_DEG_LAT - ay;
  const px = point[1] * M_PER_DEG_LNG;
  const py = point[0] * M_PER_DEG_LAT;
  const lengthSq = dx * dx + dy * dy;
  let ratio = lengthSq ? ((px - ax) * dx + (py - ay) * dy) / lengthSq : 0;
  ratio = Math.max(0, Math.min(1, ratio));
  return Math.hypot(px - ax - ratio * dx, py - ay - ratio * dy);
}

export function distanceToPathMeters(point: LatLng, path: LatLng[]): number {
  let best = 1e9;
  for (let i = 1; i < path.length; i += 1) best = Math.min(best, segmentDistance(point, path[i - 1], path[i]));
  return best;
}

/** A path with cumulative distances, used to move the simulated rider along it. */
export function pathOf(coordinates: LatLng[]): PathData {
  const pts = coordinates.map(([lat, lng]) => ({ lat, lng }));
  const cum = [0];
  for (let i = 1; i < pts.length; i += 1) {
    cum.push(cum[i - 1] + distanceMeters([pts[i - 1].lat, pts[i - 1].lng], [pts[i].lat, pts[i].lng]));
  }
  return { pts, cum, total: cum[cum.length - 1] };
}

export function alongPath(path: PathData, progress: number): Position {
  const distance = (path.total || 0) * progress;
  let i = 1;
  while (i < path.cum.length - 1 && path.cum[i] < distance) i += 1;
  const a = path.pts[i - 1];
  const b = path.pts[i] || a;
  const span = path.cum[i] - path.cum[i - 1] || 1;
  const k = Math.max(0, Math.min(1, (distance - path.cum[i - 1]) / span));
  const bearing = (Math.atan2((b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI;
  return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k, bear: (bearing + 360) % 360 };
}

export function routeMidpoint(coordinates: LatLng[]): LatLng {
  const path = pathOf(coordinates);
  const half = path.total / 2;
  let i = 1;
  while (i < path.cum.length - 1 && path.cum[i] < half) i += 1;
  const span = path.cum[i] - path.cum[i - 1] || 1;
  const k = Math.max(0, Math.min(1, (half - path.cum[i - 1]) / span));
  const a = path.pts[i - 1];
  const b = path.pts[i] || a;
  return [a.lat + (b.lat - a.lat) * k, a.lng + (b.lng - a.lng) * k];
}
