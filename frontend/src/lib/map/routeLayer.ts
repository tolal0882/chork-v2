import type { GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import type { RouteKind, RouteModel, View } from '../../types';
import { emptyFeatureCollection } from './constants';

const lineLayer = (id: string, role: string): LayerSpecification => ({
  id,
  type: 'line',
  source: 'chrok-routes',
  filter: ['==', ['get', 'role'], role],
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': ['get', 'opacity'] },
});

export function ensureRouteLayers(map: MapLibreMap): void {
  if (!map.getSource('chrok-routes')) map.addSource('chrok-routes', { type: 'geojson', data: emptyFeatureCollection() });
  if (!map.getLayer('chrok-route-halo')) map.addLayer(lineLayer('chrok-route-halo', 'halo'));
  if (!map.getLayer('chrok-route-line')) map.addLayer(lineLayer('chrok-route-line', 'line'));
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

/** The inactive route is drawn first and the selected one last, so the chosen line wins. */
export function updateRoutes(map: MapLibreMap, { routesOn, route, view, selected, step, colors, maxWater }: RouteUpdate): void {
  const source = map.getSource('chrok-routes') as GeoJSONSource | undefined;
  if (!source) return;
  const features: GeoJSON.Feature[] = [];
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
      features.push({
        type: 'Feature',
        properties: { role: 'line', color: tone, width: active ? 6.5 : 4.5, opacity: active ? 1 : 0.9 },
        geometry: { type: 'LineString', coordinates },
      });
    });
  }
  source.setData({ type: 'FeatureCollection', features });
}
