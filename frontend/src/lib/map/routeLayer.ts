import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { RouteKind, RouteModel, View } from '../../types';
import { emptyFeatureCollection } from './constants';

const ACTIVE_SOURCE = 'chrok-route-active';
const ACTIVE_LAYER = 'chrok-route-active-line';

const lineLayer = (id: string, role: string): LayerSpecification => ({
  id,
  type: 'line',
  source: 'chrok-routes',
  filter: ['==', ['get', 'role'], role],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': ['get', 'opacity'] },
});

export function congestionToColor(c: number): string {
  if (c >= 0.78) return '#DC2626'; // messy / severe traffic (red)
  if (c >= 0.62) return '#F97316'; // heavy traffic (orange)
  if (c >= 0.44) return '#F59E0B'; // moderate traffic (amber)
  return '#22C55E'; // normal / clear traffic (green)
}

export function routeTrafficTone(congestions: number[] | undefined, fallback: string): string {
  if (!congestions || congestions.length === 0) return fallback;
  const avg = congestions.reduce((sum, v) => sum + v, 0) / congestions.length;
  return congestionToColor(avg);
}

/** Builds a smooth linear MapLibre line-gradient from green -> amber -> orange -> red along the route. */
function buildTrafficGradient(congestions: number[] | undefined, fallbackColor: string): ExpressionSpecification {
  if (!congestions || congestions.length === 0) {
    return ['interpolate', ['linear'], ['line-progress'], 0, fallbackColor, 1, fallbackColor];
  }
  const hasMessy = congestions.some((c) => c >= 0.44);
  if (!hasMessy) {
    return ['interpolate', ['linear'], ['line-progress'], 0, '#22C55E', 1, '#22C55E'];
  }
  // Downsample up to 24 evenly spaced stops so the gradient is smooth and strictly increasing in [0, 1]
  const maxStops = Math.min(24, congestions.length);
  const expr: unknown[] = ['interpolate', ['linear'], ['line-progress']];
  for (let i = 0; i < maxStops; i += 1) {
    const t = maxStops === 1 ? 0 : i / (maxStops - 1);
    const idx = Math.min(congestions.length - 1, Math.round(t * (congestions.length - 1)));
    expr.push(Number(t.toFixed(4)), congestionToColor(congestions[idx]));
  }
  if (maxStops === 1) {
    expr.push(1, congestionToColor(congestions[0]));
  }
  return expr as ExpressionSpecification;
}

export function ensureRouteLayers(map: MapLibreMap): void {
  if (!map.getSource('chrok-routes')) map.addSource('chrok-routes', { type: 'geojson', data: emptyFeatureCollection() });
  if (!map.getSource(ACTIVE_SOURCE)) {
    map.addSource(ACTIVE_SOURCE, { type: 'geojson', lineMetrics: true, data: emptyFeatureCollection() });
  }
  if (!map.getLayer('chrok-route-halo')) map.addLayer(lineLayer('chrok-route-halo', 'halo'));
  if (!map.getLayer('chrok-route-line')) map.addLayer(lineLayer('chrok-route-line', 'line'));
  if (!map.getLayer(ACTIVE_LAYER)) {
    map.addLayer({
      id: ACTIVE_LAYER,
      type: 'line',
      source: ACTIVE_SOURCE,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-width': 6.5, 'line-opacity': 1, 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, '#22C55E', 1, '#22C55E'] },
    });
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

/** The inactive route is drawn first; the selected route is painted with a live linear green-to-red traffic gradient. */
export function updateRoutes(map: MapLibreMap, { routesOn, route, view, selected, step, colors, maxWater }: RouteUpdate): void {
  const source = map.getSource('chrok-routes') as GeoJSONSource | undefined;
  const activeSource = map.getSource(ACTIVE_SOURCE) as GeoJSONSource | undefined;
  if (!source) return;

  const features: GeoJSON.Feature[] = [];
  const activeFeatures: GeoJSON.Feature[] = [];

  if (routesOn && route) {
    const kinds: RouteKind[] = view === 'dir' ? [selected === 'dry' ? 'fast' : 'dry', selected] : [selected];
    kinds.forEach((kind) => {
      const active = kind === selected;
      const water = maxWater(route, kind, step);
      const tone = active || kind === 'dry' ? colors.brand : water >= 25 ? colors.avoid : water >= 10 ? colors.watch : colors.alt;
      const coordinates = route[kind].map(([lat, lng]) => [lng, lat]);

      features.push({
        type: 'Feature',
        properties: { role: 'halo', color: colors.halo, width: active ? 11 : 9, opacity: 0.95 },
        geometry: { type: 'LineString', coordinates },
      });

      if (active) {
        activeFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates },
        });
        const congs = kind === 'dry' ? route.congD : route.congF;
        if (map.getLayer(ACTIVE_LAYER)) {
          try {
            map.setPaintProperty(ACTIVE_LAYER, 'line-gradient', buildTrafficGradient(congs, tone));
          } catch {
            /* Style swapping */
          }
        }
      } else {
        features.push({
          type: 'Feature',
          properties: { role: 'line', color: tone, width: 4.5, opacity: 0.88 },
          geometry: { type: 'LineString', coordinates },
        });
      }
    });
  }

  source.setData({ type: 'FeatureCollection', features });
  activeSource?.setData({ type: 'FeatureCollection', features: activeFeatures });
}
