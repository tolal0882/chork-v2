import type { GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { RouteKind, RouteModel, View } from '../../types';
import { emptyFeatureCollection } from './constants';

const lineLayer = (id: string, role: string): LayerSpecification => ({
  id,
  type: 'line',
  source: 'chrok-routes',
  filter: ['==', ['get', 'role'], role],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: {
    'line-color': ['get', 'color'],
    'line-width': ['get', 'width'],
    'line-opacity': ['get', 'opacity'],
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

export function ensureRouteLayers(map: MapLibreMap): void {
  if (!map.getSource('chrok-routes')) map.addSource('chrok-routes', { type: 'geojson', data: emptyFeatureCollection() });
  if (!map.getLayer('chrok-route-halo')) {
    map.addLayer(lineLayer('chrok-route-halo', 'halo'));
    map.setPaintProperty('chrok-route-halo', 'line-opacity-transition', { duration: 320, delay: 0 });
    map.setPaintProperty('chrok-route-halo', 'line-width-transition', { duration: 320, delay: 0 });
  }
  if (!map.getLayer('chrok-route-line')) {
    map.addLayer(lineLayer('chrok-route-line', 'line'));
    map.setPaintProperty('chrok-route-line', 'line-opacity-transition', { duration: 320, delay: 0 });
    map.setPaintProperty('chrok-route-line', 'line-width-transition', { duration: 320, delay: 0 });
    map.setPaintProperty('chrok-route-line', 'line-color-transition', { duration: 320, delay: 0 });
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

/** Selected route uses a single distinct blue color (#0063fc) so it stands out clearly from green/amber/red traffic roads. */
export function updateRoutes(map: MapLibreMap, { routesOn, route, view, selected, colors }: RouteUpdate): void {
  const source = map.getSource('chrok-routes') as GeoJSONSource | undefined;
  if (!source) return;

  const features: GeoJSON.Feature[] = [];
  if (routesOn && route) {
    const allKinds: RouteKind[] = ['dry', 'fast', 'alt'];
    const kinds: RouteKind[] =
      view === 'dir' ? [...allKinds.filter((k) => k !== selected), selected] : [selected];
    kinds.forEach((kind) => {
      const pts = route[kind];
      if (!pts || pts.length < 2) return;
      const active = kind === selected;
      const tone = active ? colors.brand : colors.alt;
      const coordinates = pts.map(([lat, lng]) => [lng, lat]);
      features.push({
        type: 'Feature',
        properties: { role: 'halo', color: colors.halo, width: active ? 11.5 : 8.0, opacity: active ? 0.95 : 0.72 },
        geometry: { type: 'LineString', coordinates },
      });
      features.push({
        type: 'Feature',
        properties: { role: 'line', color: tone, width: active ? 6.5 : 4.2, opacity: active ? 1 : 0.68 },
        geometry: { type: 'LineString', coordinates },
      });
    });
  }
  source.setData({ type: 'FeatureCollection', features });
}
