import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import type { AppState, LatLng, NavRuntime, Position } from '../../types';
import { alongPath } from '../geometry';
import { NAVIGATION_ZOOM } from './constants';

const TRIP_SECONDS = 52;
const INITIAL_CAMERA_MS = 900;
const RECENTER_CAMERA_MS = 500;
const HEADING_LOOKAHEAD_METERS = 18;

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

/**
 * Advances the simulated rider along the chosen route each animation frame:
 * moves the rider marker, keeps the camera following, and reports progress.
 */
export function createNavigationSim({ getState, getNav, getMap, rider, onProgress }: SimOptions) {
  let lastFrame = 0;
  let lastReport = 0;
  let cameraLockUntil = 0;
  let following = false;
  let heading: number | null = null;

  function smoothAngle(current: number | null, target: number, delta: number): number {
    if (current === null) return target;
    const turn = ((target - current + 540) % 360) - 180;
    return (current + turn * (1 - Math.exp(-delta * 9)) + 360) % 360;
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

  function setRiderPosition(position: Position, bearing: number): void {
    rider.latLng = [position.lat, position.lng];
    if (!rider.marker) return;
    rider.marker.setLngLat([position.lng, position.lat]);
    const arrow = rider.marker.getElement()?.querySelector<HTMLElement>('.me-arrow-wrap');
    if (arrow) arrow.style.transform = `rotate(${bearing}deg)`;
  }

  function tick(timestamp: number): void {
    const delta = Math.min(0.05, (timestamp - lastFrame) / 1000 || 0);
    lastFrame = timestamp;
    const state = getState();
    const nav = getNav();
    const map = getMap();
    if (state.view !== 'nav' || !nav.path || !map) return;
    if (nav.progress < 1) nav.progress = Math.min(1, nav.progress + delta / TRIP_SECONDS);
    const position = alongPath(nav.path, nav.progress);
    heading = smoothAngle(heading, headingAhead(nav.progress), delta);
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
      /* Position and camera now share the same animation frame. Repeated
         easeTo calls restart interpolation and create a visible stop-start
         motion, while jumpTo is smooth here because the input is continuous. */
      map.jumpTo({
        center: [position.lng, position.lat],
        zoom: Math.max(map.getZoom(), NAVIGATION_ZOOM),
        pitch: 60,
        bearing: heading,
      });
    }
    if (timestamp - lastReport > 160) {
      onProgress();
      lastReport = timestamp;
    }
    if (nav.progress >= 1 && !nav.arrived) {
      nav.arrived = true;
      onProgress();
    }
  }

  /** 3D rider view: pitch 60, heading-up, zoomed in for the first turn. */
  function begin(): void {
    const map = getMap();
    const nav = getNav();
    if (!map || !nav.path) return;
    const start = alongPath(nav.path, 0);
    lastFrame = 0;
    heading = headingAhead(0);
    following = true;
    cameraLockUntil = performance.now() + INITIAL_CAMERA_MS;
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
