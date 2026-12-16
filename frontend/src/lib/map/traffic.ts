import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { fetchTrafficSegments, type RemoteTrafficSegment } from '../../services/apiClient';
import { labelAnchorId } from './anchor';

const LIVE_SOURCE = 'chrok-live-traffic';
const LIVE_LAYER = 'chrok-live-traffic-flow';
const liveCache = new Map<number, { ts: number; data: GeoJSON.FeatureCollection }>();

function segmentsToGeoJson(segs: RemoteTrafficSegment[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: segs.map((s) => ({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [s.start, s.end] },
      properties: { color: s.color || '#22C55E', congestion: s.congestion, name: s.name, speed: s.est_speed_kmh },
    })),
  };
}

function syncLiveTraffic(map: MapLibreMap, step: number): void {
  const cached = liveCache.get(step);
  const now = Date.now();
  const apply = (fc: GeoJSON.FeatureCollection) => {
    const src = map.getSource(LIVE_SOURCE) as GeoJSONSource | undefined;
    if (src) src.setData(fc);
  };
  if (cached && now - cached.ts < 60_000) {
    apply(cached.data);
    return;
  }
  fetchTrafficSegments(step).then((segs) => {
    if (!segs?.length) return;
    const fc = segmentsToGeoJson(segs);
    liveCache.set(step, { ts: Date.now(), data: fc });
    apply(fc);
  });
}

/*
 * Traffic is painted from OpenFreeMap's own OpenMapTiles transportation layer,
 * not from hand-drawn polylines. That keeps the overlay exactly on every mapped
 * road, including minor/service roads that only appear at neighborhood zooms.
 *
 * This is still a demo prediction, not live vehicle telemetry: road hierarchy
 * provides baseline demand, a stable OSM feature-id variation prevents every
 * segment of a class looking identical, and the forecast step models the storm
 * adding congestion over time.
 */
const BASE_SOURCE = 'openmaptiles';
const SOURCE_LAYER = 'transportation';
const CASING_LAYER = 'chrok-traffic-casing';
const FLOW_LAYER = 'chrok-traffic-flow';
const LEGACY_LAYER = 'chrok-traffic-line';
const LEGACY_SOURCE = 'chrok-traffic';

const ROAD_CLASSES = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'minor',
  'service',
  'track',
  'street',
  'street_limited',
];

const VEHICLE_ROADS: FilterSpecification = [
  'all',
  ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false],
  ['match', ['get', 'class'], ROAD_CLASSES, true, false],
];

const STEP_BOOST = [0, 0.07, 0.15, 0.24];

/** Estimated vehicle load in the 0–1 range. */
function loadExpression(stepValue: number): ExpressionSpecification {
  const step = Math.max(0, Math.min(3, Math.round(stepValue || 0)));
  return [
    'min',
    1,
    [
      '+',
      [
        'match',
        ['get', 'class'],
        'motorway',
        0.75,
        'trunk',
        0.82,
        'primary',
        0.7,
        'secondary',
        0.57,
        'tertiary',
        0.43,
        'minor',
        0.27,
        'street',
        0.27,
        'street_limited',
        0.23,
        'service',
        0.15,
        'track',
        0.08,
        0.2,
      ],
      /* OpenMapTiles keeps an OSM feature id where available. The modulo adds
         subtle, stable variation between corridors without shifting geometry. */
      ['*', 0.12, ['/', ['%', ['to-number', ['id'], 0], 11], 10]],
      STEP_BOOST[step],
    ],
  ];
}

function colorExpression(step: number): ExpressionSpecification {
  return [
    'interpolate',
    ['linear'],
    loadExpression(step),
    0,
    '#22C55E',
    0.44,
    '#22C55E',
    0.55,
    '#F59E0B',
    0.73,
    '#EF4444',
  ];
}

/** Major corridors stay legible city-wide; local streets appear as users zoom in. */
const WIDTH: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  10,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    2.2,
    'primary',
    1.8,
    ['secondary', 'tertiary'],
    1.1,
    0,
  ],
  14,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    5.4,
    'primary',
    4.5,
    'secondary',
    3.5,
    'tertiary',
    2.8,
    ['minor', 'street', 'street_limited'],
    1.5,
    ['service', 'track'],
    0.8,
    1,
  ],
  18,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    10,
    'primary',
    8.5,
    'secondary',
    7,
    'tertiary',
    5.8,
    ['minor', 'street', 'street_limited'],
    3.8,
    ['service', 'track'],
    2.2,
    2.8,
  ],
];

const CASING_WIDTH: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  10,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    3,
    'primary',
    2.6,
    ['secondary', 'tertiary'],
    1.9,
    0,
  ],
  14,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    6.8,
    'primary',
    5.9,
    'secondary',
    4.9,
    'tertiary',
    4.2,
    ['minor', 'street', 'street_limited'],
    2.7,
    ['service', 'track'],
    2,
    2.2,
  ],
  18,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    12.2,
    'primary',
    10.7,
    'secondary',
    9.2,
    'tertiary',
    8,
    ['minor', 'street', 'street_limited'],
    6,
    ['service', 'track'],
    4.4,
    5,
  ],
];

function removeLegacyLayer(map: MapLibreMap): void {
  try {
    if (map.getLayer(LEGACY_LAYER)) map.removeLayer(LEGACY_LAYER);
    if (map.getSource(LEGACY_SOURCE)) map.removeSource(LEGACY_SOURCE);
  } catch {
    /* A style swap may already have removed it. */
  }
}

export function setTrafficVisibility(map: MapLibreMap, visible: boolean): void {
  [CASING_LAYER, FLOW_LAYER].forEach((id) => {
    if (!map.getLayer(id)) return;
    try {
      map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    } catch {
      /* A style swap can remove the layer between the check and update. */
    }
  });
}

function updateTraffic(map: MapLibreMap, step: number, visible: boolean): void {
  if (map.getLayer(FLOW_LAYER)) {
    try {
      map.setPaintProperty(FLOW_LAYER, 'line-color', colorExpression(step));
    } catch {
      /* Style is changing; style.load will rebuild the layer. */
    }
  }
  setTrafficVisibility(map, visible);
}

export function ensureTrafficLayer(map: MapLibreMap, step: number, visible: boolean): void {
  removeLegacyLayer(map);
  if (!map.getSource(BASE_SOURCE)) return;

  const before = map.getLayer('chrok-route-halo') ? 'chrok-route-halo' : labelAnchorId(map);
  const visibility = visible ? 'visible' : 'none';

  if (!map.getLayer(CASING_LAYER)) {
    map.addLayer(
      {
        id: CASING_LAYER,
        type: 'line',
        source: BASE_SOURCE,
        'source-layer': SOURCE_LAYER,
        minzoom: 10,
        filter: VEHICLE_ROADS,
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
        paint: {
          'line-color': 'rgba(5,11,20,.72)',
          'line-width': CASING_WIDTH,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.45, 14, 0.62, 18, 0.72],
        },
      },
      before,
    );
  }

  if (!map.getLayer(FLOW_LAYER)) {
    map.addLayer(
      {
        id: FLOW_LAYER,
        type: 'line',
        source: BASE_SOURCE,
        'source-layer': SOURCE_LAYER,
        minzoom: 10,
        filter: VEHICLE_ROADS,
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
        paint: {
          'line-color': colorExpression(step),
          'line-width': WIDTH,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.68, 14, 0.84, 18, 0.92],
        },
      },
      before,
    );
  }

  if (!map.getSource(LIVE_SOURCE)) {
    map.addSource(LIVE_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  }
  if (!map.getLayer(LIVE_LAYER)) {
    map.addLayer(
      {
        id: LIVE_LAYER,
        type: 'line',
        source: LIVE_SOURCE,
        minzoom: 10,
        layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.6, 14, 5.2, 18, 9.5],
          'line-opacity': 0.94,
        },
      },
      before,
    );
  }

  updateTraffic(map, step, visible);
  if (map.getLayer(LIVE_LAYER)) map.setLayoutProperty(LIVE_LAYER, 'visibility', visibility);
  if (visible) syncLiveTraffic(map, step);
}
