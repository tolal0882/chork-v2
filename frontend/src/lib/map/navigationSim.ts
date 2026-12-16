import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { HOME, LIVE_HEADING } from '../../data/places';
import type { AppState, LatLng, NavRuntime, PathData, Position } from '../../types';
import { alongPath, distanceMeters } from '../geometry';
import { NAVIGATION_ZOOM } from './constants';

const INITIAL_CAMERA_MS = 900;
const RECENTER_CAMERA_MS = 500;
const HEADING_LOOKAHEAD_METERS = 18;
const ARRIVAL_RADIUS_METERS = 35;

export interface Rider {
  marker: Marker | null;
  latLng: LatLng | null;
}

interface SimOptions {
  getState: () => AppState;
  getNav: () => NavRuntime;
  getMap: () => MapLibreMap | null;
  rider: Rider;
  onProgress: () => void;
}

/** Projects a real GPS coordinate onto the active route to compute true 0..1 progress. */
function projectProgressOnPath(path: PathData, pos: LatLng): number {
  if (!path.pts.length || path.total <= 0) return 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < path.pts.length; i++) {
    const d = distanceMeters(pos, [path.pts[i].lat, path.pts[i].lng]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return Math.max(0, Math.min(1, path.cum[bestIdx] / path.total));
}

/**
 * Tracks the user's real live GPS location during navigation:
 * stays stationary when the user is not moving, smoothly follows real movement,
 * computes true route progress, and only marks arrival near the destination.
 */
export function createNavigationSim({ getState, getNav, getMap, rider, onProgress }: SimOptions) {
  let lastFrame = 0;
  let lastReport = 0;
  let cameraLockUntil = 0;
  let following = false;
  let heading: number | null = null;
  let smoothLat: number | null = null;
  let smoothLng: number | null = null;

  function smoothAngle(current: number | null, target: number, delta: number): number {
    if (current === null) return target;
    const turn = ((target - current + 540) % 360) - 180;
    return (current + turn * (1 - Math.exp(-delta * 7)) + 360) % 360;
  }

  function headingAhead(progress: number): number {
    const nav = getNav();
    if (!nav.path) return heading ?? 0;
    const current = alongPath(nav.path, progress);
    const lookahead = Math.min(1, progress + HEADING_LOOKAHEAD_METERS / Math.max(nav.path.total, 1));
    const ahead = alongPath(nav.path, lookahead);
    if (ahead.lat === current.lat && ahead.lng === current.lng) return current.bear;
    const bearing =
      (Math.atan2(
        (ahead.lng - current.lng) * Math.cos((current.lat * Math.PI) / 180),
        ahead.lat - current.lat,
      ) *
        180) /
      Math.PI;
    return (bearing + 360) % 360;
  }

  function setRiderPosition(position: Position, worldBearing: number): void {
    rider.latLng = [position.lat, position.lng];
    if (!rider.marker) return;
    rider.marker.setLngLat([position.lng, position.lat]);
    const map = getMap();
    const mapBearing = map ? map.getBearing() : 0;
    const screenBearing = ((worldBearing - mapBearing) % 360 + 360) % 360;
    const arrow = rider.marker.getElement()?.querySelector<HTMLElement>('.me-arrow-wrap');
    if (arrow) arrow.style.transform = `rotate(${screenBearing}deg)`;
  }

  function tick(timestamp: number): void {
    const delta = Math.min(0.05, (timestamp - lastFrame) / 1000 || 0.016);
    lastFrame = timestamp;
    const state = getState();
    const nav = getNav();
    const map = getMap();
    if (state.view !== 'nav' || !nav.path || !map) return;

    // Follow real live GPS position (HOME is updated live by navigator.geolocation.watchPosition)
    const targetLat = HOME[0];
    const targetLng = HOME[1];
    if (smoothLat === null || smoothLng === null) {
      smoothLat = targetLat;
      smoothLng = targetLng;
    } else {
      const alpha = 1 - Math.exp(-delta * 8);
      smoothLat += (targetLat - smoothLat) * alpha;
      smoothLng += (targetLng - smoothLng) * alpha;
    }

    // True progress along route based on real GPS position (never auto-advances when stationary)
    const liveProgress = projectProgressOnPath(nav.path, [smoothLat, smoothLng]);
    nav.progress = liveProgress;

    // Prefer live device compass / GPS heading so the arrow rotates when the user turns
    const dLat = targetLat - smoothLat;
    const dLng = targetLng - smoothLng;
    const movedDeg = Math.hypot(dLat, dLng);
    const desiredBearing =
      LIVE_HEADING.deg !== null
        ? LIVE_HEADING.deg
        : movedDeg > 0.000015
          ? ((Math.atan2(dLng * Math.cos((smoothLat * Math.PI) / 180), dLat) * 180) / Math.PI + 360) % 360
          : headingAhead(liveProgress);

    heading = smoothAngle(heading, desiredBearing, delta);
    const position: Position = { lat: smoothLat, lng: smoothLng, bear: heading };
    setRiderPosition(position, heading);

    if (state.follow && !following) {
      following = true;
      cameraLockUntil = timestamp + RECENTER_CAMERA_MS;
      map.easeTo({
        center: [position.lng, position.lat],
        zoom: Math.max(map.getZoom(), NAVIGATION_ZOOM),
        pitch: 60,
        bearing: heading,
        duration: RECENTER_CAMERA_MS,
        essential: true,
      });
    } else if (!state.follow) {
      following = false;
    } else if (timestamp >= cameraLockUntil) {
      map.jumpTo({
        center: [position.lng, position.lat],
        zoom: Math.max(map.getZoom(), NAVIGATION_ZOOM),
        pitch: 60,
        bearing: heading,
      });
    }

    if (timestamp - lastReport > 250) {
      onProgress();
      lastReport = timestamp;
    }

    const destPt = nav.path.pts[nav.path.pts.length - 1];
    const distToDest = destPt ? distanceMeters([targetLat, targetLng], [destPt.lat, destPt.lng]) : Infinity;
    if (distToDest <= ARRIVAL_RADIUS_METERS && !nav.arrived) {
      nav.progress = 1;
      nav.arrived = true;
      onProgress();
    }
  }

  /** 3D rider view centered on the user's real live GPS location. */
  function begin(): void {
    const map = getMap();
    const nav = getNav();
    if (!map || !nav.path) return;
    smoothLat = HOME[0];
    smoothLng = HOME[1];
    nav.progress = projectProgressOnPath(nav.path, HOME);
    nav.arrived = false;
    lastFrame = 0;
    heading = headingAhead(nav.progress);
    following = true;
    cameraLockUntil = performance.now() + INITIAL_CAMERA_MS;
    const start: Position = { lat: HOME[0], lng: HOME[1], bear: heading };
    setRiderPosition(start, heading);
    map.easeTo({
      center: [start.lng, start.lat],
      zoom: Math.max(map.getZoom(), NAVIGATION_ZOOM),
      pitch: 60,
      bearing: heading,
      duration: INITIAL_CAMERA_MS,
      essential: true,
    });
  }

  return { begin, tick };
}
