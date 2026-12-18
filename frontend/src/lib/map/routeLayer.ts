import type { GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { RouteKind, RouteModel, View } from '../../types';
import { emptyFeatureCollection } from './constants';

const lineLayer = (id: string, source: string, role: string): LayerSpecification => ({
  id,
  type: 'line',
  source,
  filter: ['==', ['get', 'role'], role],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': ['get', 'color'],
    'line-width': ['get', 'width'],
    'line-opacity': 1,
  },
});

export function congestionToColor(c: number): string {
  if (c >= 0.78) return '#DC2626';
  if (c >= 0.62) return '#F97316';
  if (c >= 0.44) return '#F59E0B';
  return '#22C55E';
}

export function routeTrafficTone(congestions: number[] | undefined, fallback: string): string {
  if (!congestions || congestions.length === 0) return fallback;
  const avg = congestions.reduce((sum, v) => sum + v, 0) / congestions.length;
  return congestionToColor(avg);
}

let activeAnimFrame = 0;
let lastActiveKey = '';

export function cancelRouteAnimation(): void {
  if (activeAnimFrame) {
    cancelAnimationFrame(activeAnimFrame);
    activeAnimFrame = 0;
  }
  lastActiveKey = '';
}

function animateActiveRouteIn(map: MapLibreMap): void {
  if (activeAnimFrame) cancelAnimationFrame(activeAnimFrame);
  const duration = 300;
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    // Cubic ease-out
    const eased = 1 - Math.pow(1 - t, 3);
    const lineOpacity = 0.28 + 0.72 * eased;
    const haloOpacity = 0.25 + 0.70 * eased;
    try {
      if (map.getLayer('chrok-route-line')) map.setPaintProperty('chrok-route-line', 'line-opacity', lineOpacity);
      if (map.getLayer('chrok-route-halo')) map.setPaintProperty('chrok-route-halo', 'line-opacity', haloOpacity);
    } catch {
      return;
    }
    if (t < 1) {
      activeAnimFrame = requestAnimationFrame(step);
    } else {
      activeAnimFrame = 0;
    }
  };
  activeAnimFrame = requestAnimationFrame(step);
}

export function ensureRouteLayers(map: MapLibreMap): void {
  if (!map.getSource('chrok-routes-alt')) map.addSource('chrok-routes-alt', { type: 'geojson', data: emptyFeatureCollection() });
  if (!map.getSource('chrok-routes')) map.addSource('chrok-routes', { type: 'geojson', data: emptyFeatureCollection() });
  if (!map.getLayer('chrok-route-alt-halo')) {
    map.addLayer(lineLayer('chrok-route-alt-halo', 'chrok-routes-alt', 'halo'));
    map.setPaintProperty('chrok-route-alt-halo', 'line-opacity', 0.68);
  }
  if (!map.getLayer('chrok-route-alt-line')) {
    map.addLayer(lineLayer('chrok-route-alt-line', 'chrok-routes-alt', 'line'));
    map.setPaintProperty('chrok-route-alt-line', 'line-opacity', 0.66);
  }
  if (!map.getLayer('chrok-route-halo')) {
    map.addLayer(lineLayer('chrok-route-halo', 'chrok-routes', 'halo'));
    map.setPaintProperty('chrok-route-halo', 'line-opacity', 0.95);
  }
  if (!map.getLayer('chrok-route-line')) {
    map.addLayer(lineLayer('chrok-route-line', 'chrok-routes', 'line'));
    map.setPaintProperty('chrok-route-line', 'line-opacity', 1);
  }
}

interface RouteUpdate {
  routesOn: boolean;
  route: RouteModel | null;
  view: View;
  selected: RouteKind;
  step: number;
  colors: { brand: string; halo: string; alt: string; watch: string; avoid: string };
  maxWater: (route: RouteModel, kind: RouteKind, step: number) => number;
}

/** Selected route uses a single distinct blue color (#0063fc) with a smooth 60fps cross-fade when switching routes. */
export function updateRoutes(map: MapLibreMap, { routesOn, route, view, selected, colors }: RouteUpdate): void {
  const activeSrc = map.getSource('chrok-routes') as GeoJSONSource | undefined;
  const altSrc = map.getSource('chrok-routes-alt') as GeoJSONSource | undefined;
  if (!activeSrc || !altSrc) return;

  const activeFeatures: GeoJSON.Feature[] = [];
  const altFeatures: GeoJSON.Feature[] = [];

  if (routesOn && route && !route.placeholder) {
    const available = route.availableKinds?.length ? route.availableKinds : (['dry', 'fast'] as RouteKind[]);
    const kinds: RouteKind[] = view === 'dir' ? available : [selected];
    kinds.forEach((kind) => {
      const pts = route[kind];
      if (!pts || pts.length < 2) return;
      const active = kind === selected;
      const coordinates = pts.map(([lat, lng]) => [lng, lat]);
      const target = active ? activeFeatures : altFeatures;
      target.push({
        type: 'Feature',
        properties: { role: 'halo', color: colors.halo, width: active ? 11.5 : 8.0 },
        geometry: { type: 'LineString', coordinates },
      });
      target.push({
        type: 'Feature',
        properties: { role: 'line', color: active ? colors.brand : colors.alt, width: active ? 6.5 : 4.2 },
        geometry: { type: 'LineString', coordinates },
      });
    });

    const activePts = route[selected];
    const nextKey = `${selected}:${activePts?.length ?? 0}:${activePts?.[1]?.[0]?.toFixed(4) ?? ''}`;
    activeSrc.setData({ type: 'FeatureCollection', features: activeFeatures });
    altSrc.setData({ type: 'FeatureCollection', features: altFeatures });
    if (nextKey !== lastActiveKey) {
      lastActiveKey = nextKey;
      animateActiveRouteIn(map);
    }
  } else {
    lastActiveKey = '';
    activeSrc.setData({ type: 'FeatureCollection', features: [] });
    altSrc.setData({ type: 'FeatureCollection', features: [] });
  }
}
