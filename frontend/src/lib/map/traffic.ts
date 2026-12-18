import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { fetchTrafficSegments, type RemoteTrafficSegment } from '../../services/apiClient';
import { labelAnchorId } from './anchor';

const LIVE_SOURCE = 'chrok-live-traffic';
const LIVE_LAYER = 'chrok-live-traffic-flow';
const LIVE_REFRESH_MS = 15_000;
const liveCache = new Map<number, { ts: number; data: GeoJSON.FeatureCollection }>();
let liveTrafficTimer: number | null = null;
let liveTrafficCtx: { map: MapLibreMap; step: number } | null = null;
let liveTrafficSeq = 0;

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

function syncLiveTraffic(map: MapLibreMap, step: number, force = false): void {
  const seq = ++liveTrafficSeq;
  const cached = liveCache.get(step);
  const now = Date.now();
  const apply = (fc: GeoJSON.FeatureCollection) => {
    try {
      const src = map.getSource(LIVE_SOURCE) as GeoJSONSource | undefined;
      if (src) src.setData(fc);
    } catch {
      /* map may have been destroyed */
    }
  };
  if (!force && cached && now - cached.ts < LIVE_REFRESH_MS) {
    apply(cached.data);
    return;
  }
  fetchTrafficSegments(step).then((segs) => {
    if (seq !== liveTrafficSeq || !liveTrafficCtx || liveTrafficCtx.map !== map) return;
    if (!segs?.length) return;
    const fc = segmentsToGeoJson(segs);
    liveCache.set(step, { ts: Date.now(), data: fc });
    apply(fc);
  });
}

export function stopLiveTrafficPolling(): void {
  liveTrafficSeq += 1;
  liveTrafficCtx = null;
  if (liveTrafficTimer !== null) {
    window.clearInterval(liveTrafficTimer);
    liveTrafficTimer = null;
  }
}

function setLiveTrafficPolling(map: MapLibreMap, step: number, active: boolean): void {
  if (!active) {
    stopLiveTrafficPolling();
    return;
  }
  liveTrafficCtx = { map, step };
  if (liveTrafficTimer === null) {
    liveTrafficTimer = window.setInterval(() => {
      if (!liveTrafficCtx) return;
      syncLiveTraffic(liveTrafficCtx.map, liveTrafficCtx.step, true);
    }, LIVE_REFRESH_MS);
  }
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

const STEP_BOOST = [0, 0.06, 0.12, 0.18, 0.25];

/** Estimated vehicle load in the 0–1 range. */
function loadExpression(stepValue: number): ExpressionSpecification {
  const step = Math.max(0, Math.min(4, Math.round(stepValue || 0)));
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
    '#86EFAC',
    0.44,
    '#86EFAC',
    0.58,
    '#FCD34D',
    0.72,
    '#FDBA74',
    0.85,
    '#F87171',
  ];
}

const LIVE_COLOR: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['coalesce', ['get', 'congestion'], 0.3],
  0.0,
  '#86EFAC',
  0.44,
  '#86EFAC',
  0.58,
  '#FCD34D',
  0.72,
  '#FDBA74',
  0.86,
  '#F87171',
];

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
    1.4,
    'primary',
    1.1,
    ['secondary', 'tertiary'],
    0.7,
    0,
  ],
  14,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    3.2,
    'primary',
    2.6,
    'secondary',
    2.0,
    'tertiary',
    1.6,
    ['minor', 'street', 'street_limited'],
    0.9,
    ['service', 'track'],
    0.5,
    0.7,
  ],
  18,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    5.6,
    'primary',
    4.6,
    'secondary',
    3.8,
    'tertiary',
    3.0,
    ['minor', 'street', 'street_limited'],
    2.0,
    ['service', 'track'],
    1.2,
    1.5,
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
    1.9,
    'primary',
    1.6,
    ['secondary', 'tertiary'],
    1.1,
    0,
  ],
  14,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    4.0,
    'primary',
    3.4,
    'secondary',
    2.8,
    'tertiary',
    2.3,
    ['minor', 'street', 'street_limited'],
    1.5,
    ['service', 'track'],
    1.0,
    1.2,
  ],
  18,
  [
    'match',
    ['get', 'class'],
    ['motorway', 'trunk'],
    6.8,
    'primary',
    5.8,
    'secondary',
    4.8,
    'tertiary',
    4.0,
    ['minor', 'street', 'street_limited'],
    2.8,
    ['service', 'track'],
    2.0,
    2.3,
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
  if (!visible) setLiveTrafficPolling(map, 0, false);
  [CASING_LAYER, FLOW_LAYER, LIVE_LAYER].forEach((id) => {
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

  const before = map.getLayer('chrok-route-alt-halo')
    ? 'chrok-route-alt-halo'
    : map.getLayer('chrok-route-halo')
      ? 'chrok-route-halo'
      : labelAnchorId(map);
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
          'line-color': 'rgba(255,255,255,.32)',
          'line-width': CASING_WIDTH,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.16, 14, 0.24, 18, 0.3],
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
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.36, 14, 0.48, 18, 0.56],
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
          'line-color': LIVE_COLOR,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.6, 14, 3.0, 18, 5.2],
          'line-opacity': 0.56,
        },
      },
      before,
    );
  }

  updateTraffic(map, step, visible);
  if (map.getLayer(LIVE_LAYER)) map.setLayoutProperty(LIVE_LAYER, 'visibility', visibility);
  setLiveTrafficPolling(map, step, visible);
  if (visible) syncLiveTraffic(map, step);
}
