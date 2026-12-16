import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl';
import { labelAnchorId } from './anchor';
import type { ThemeName } from './constants';

const heightExpression = (): ExpressionSpecification => ['case', ['has', 'render_height'], ['get', 'render_height'], 8];
const baseExpression = (): ExpressionSpecification => ['case', ['has', 'render_min_height'], ['get', 'render_min_height'], 0];

const darkColor = (): ExpressionSpecification => [
  'interpolate', ['linear'], heightExpression(),
  0, '#1A2638', 20, '#22344C', 60, '#2C4867', 120, '#3A6087',
];
const lightColor = (): ExpressionSpecification => [
  'interpolate', ['linear'], heightExpression(),
  0, '#DCE2EA', 40, '#CBD4E1', 120, '#B8C5D6',
];

const buildingPaint = (theme: ThemeName) => ({
  'fill-extrusion-color': theme === 'dark' ? darkColor() : lightColor(),
  'fill-extrusion-height': heightExpression(),
  'fill-extrusion-base': baseExpression(),
  'fill-extrusion-opacity': theme === 'dark' ? 0.94 : 0.9,
});

export function setBuildingVisibility(map: MapLibreMap, visible: boolean): void {
  let layers: { id: string; type: string; source?: string; 'source-layer'?: string }[] = [];
  try {
    layers = (map.getStyle().layers || []) as typeof layers;
  } catch {
    return;
  }
  layers
    .filter(
      (layer) =>
        layer.type === 'fill-extrusion' &&
        (layer.id === 'chrok-3d-buildings' || (layer.source === 'openmaptiles' && layer['source-layer'] === 'building')),
    )
    .forEach((layer) => {
      try {
        map.setLayoutProperty(layer.id, 'visibility', visible ? 'visible' : 'none');
      } catch {
        /* layer vanished during a style swap */
      }
    });
}

/** Make sure 3D massing exists at every zoom Chrok uses and matches the theme. */
export function ensureBuildings(map: MapLibreMap, theme: ThemeName, visible: boolean): void {
  if (!map.getSource('openmaptiles')) return;
  let extrusions: { id: string; minzoom?: number; maxzoom?: number }[] = [];
  try {
    extrusions = (map.getStyle().layers || []).filter(
      (layer) =>
        layer.type === 'fill-extrusion' &&
        (layer as { source?: string }).source === 'openmaptiles' &&
        (layer as { 'source-layer'?: string })['source-layer'] === 'building',
    );
  } catch {
    return;
  }
  /* Liberty ships building-3d at z14; bring every extrusion down to z13. */
  extrusions.forEach((layer) => {
    if ((layer.minzoom || 0) > 13) {
      try {
        map.setLayerZoomRange(layer.id, 13, layer.maxzoom || 24);
      } catch {
        /* ignore */
      }
    }
  });
  if (!extrusions.length) {
    try {
      map.addLayer(
        {
          id: 'chrok-3d-buildings',
          type: 'fill-extrusion',
          source: 'openmaptiles',
          'source-layer': 'building',
          minzoom: 13,
          paint: buildingPaint(theme),
        },
        labelAnchorId(map),
      );
      extrusions = [{ id: 'chrok-3d-buildings' }];
    } catch {
      return;
    }
  }
  const paint = buildingPaint(theme);
  extrusions.forEach((layer) => {
    try {
      if (theme === 'dark') map.setPaintProperty(layer.id, 'fill-extrusion-color', paint['fill-extrusion-color']);
      map.setPaintProperty(layer.id, 'fill-extrusion-height', paint['fill-extrusion-height']);
      map.setPaintProperty(layer.id, 'fill-extrusion-base', paint['fill-extrusion-base']);
      map.setPaintProperty(layer.id, 'fill-extrusion-opacity', paint['fill-extrusion-opacity']);
    } catch {
      /* ignore */
    }
  });
  setBuildingVisibility(map, visible);
}
