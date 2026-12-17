import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { FloodSpot, LatLng } from '../../types';
import { levelOf, type Level } from '../floodRisk';
import { labelAnchorId } from './anchor';
import { emptyFeatureCollection } from './constants';

/** A circle as a GeoJSON polygon, so flood depth is a data-driven vector layer. */
function circleFeature([lat, lng]: LatLng, radius: number, properties: Record<string, unknown>): GeoJSON.Feature {
  const earth = 6378137;
  const angular = radius / earth;
  const latRad = (lat * Math.PI) / 180;
  const coordinates: [number, number][] = [];
  for (let i = 0; i <= 64; i += 1) {
    const bearing = (2 * Math.PI * i) / 64;
    const lat2 = Math.asin(Math.sin(latRad) * Math.cos(angular) + Math.cos(latRad) * Math.sin(angular) * Math.cos(bearing));
    const lng2 =
      (lng * Math.PI) / 180 +
      Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(latRad), Math.cos(angular) - Math.sin(latRad) * Math.sin(lat2));
    coordinates.push([(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [coordinates] }, properties };
}

export function ensureFloodLayers(map: MapLibreMap): void {
  if (!map.getSource('chrok-flood')) map.addSource('chrok-flood', { type: 'geojson', data: emptyFeatureCollection() });
  const before = labelAnchorId(map);
  if (!map.getLayer('chrok-flood-fill')) {
    map.addLayer(
      {
        id: 'chrok-flood-fill',
        type: 'fill',
        source: 'chrok-flood',
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'fillOpacity'], 'fill-antialias': true },
      },
      before,
    );
  }
  if (!map.getLayer('chrok-flood-line')) {
    map.addLayer(
      {
        id: 'chrok-flood-line',
        type: 'line',
        source: 'chrok-flood',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'lineWidth'], 'line-opacity': ['get', 'lineOpacity'] },
      },
      before,
    );
  }
}

interface FloodUpdate {
  show: boolean;
  colors: Record<Level, string>;
  spots: FloodSpot[];
  step: number;
  selectedIndex: number;
}

export function updateFlood(map: MapLibreMap, { show, colors, spots, step, selectedIndex }: FloodUpdate): void {
  const source = map.getSource('chrok-flood') as GeoJSONSource | undefined;
  if (!source) return;
  const features: GeoJSON.Feature[] = [];
  if (show) {
    spots.forEach((spot, index) => {
      const depth = spot.d[step] ?? 0;
      const selected = selectedIndex === index;
      features.push(
        circleFeature(spot.p, Math.max(55, 48 + depth * 6.4), {
          color: colors[levelOf(depth)],
          fillOpacity: selected ? 0.4 : 0.24,
          lineWidth: selected ? 3 : 1.5,
          lineOpacity: selected ? 1 : 0.8,
        }),
      );
    });
  }
  source.setData({ type: 'FeatureCollection', features });
  const visibility = show ? 'visible' : 'none';
  ['chrok-flood-fill', 'chrok-flood-line'].forEach((id) => {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility);
  });
}
