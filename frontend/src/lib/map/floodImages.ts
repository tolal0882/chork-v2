import type { ImageSource, Map as MapLibreMap } from 'maplibre-gl';
import type { FloodSpot } from '../../types';
import type { ThemeName } from './constants';
import { FLOOD_IMAGE_SETS } from './floodImageSets';

/**
 * Street-level flood images for the flood hotspots.
 *
 * Each image is a pre-rendered water-depth layer, one per timeline step, made by
 * prototypes/lowground-fill (elevation + OpenStreetMap roads and buildings):
 * water runs along streets, buildings stay dry, deeper water is stronger.
 * Neighbouring hotspots share one grid, so their water joins without overlapping.
 * Day and night versions use different colours so the water reads on both maps.
 * For these hotspots the drawn corridor shapes in floodLayer.ts are skipped.
 * The list itself is generated into floodImageSets.ts.
 */
export interface FloodImageSet {
  spotName: string;
  folder: string;
  /** Corners: top-left, top-right, bottom-right, bottom-left as [lng, lat]. */
  coordinates: [[number, number], [number, number], [number, number], [number, number]];
}

const IMAGE_SETS = FLOOD_IMAGE_SETS;

const sourceId = (set: FloodImageSet) => `chrok-flood-img-${set.folder.split('/').pop()}`;

function imageUrl(set: FloodImageSet, theme: ThemeName, step: number): string {
  const file = `${import.meta.env.BASE_URL}${set.folder}/${theme === 'dark' ? 'night' : 'day'}-${step}.webp`;
  return new URL(file, window.location.href).href;
}

export function hasFloodImage(spot: FloodSpot): boolean {
  return IMAGE_SETS.some((set) => set.spotName === spot.n);
}

interface ImageLayerState {
  theme: ThemeName;
  url: Record<string, string>;
  visible: Record<string, boolean>;
}

const stateByMap = new WeakMap<MapLibreMap, ImageLayerState>();

/** Adds the image layers below the flood shapes. Call after every style load, with that style's theme. */
export function ensureFloodImageLayers(map: MapLibreMap, theme: ThemeName, beforeId?: string): void {
  const state: ImageLayerState = { theme, url: {}, visible: {} };
  stateByMap.set(map, state);
  for (const set of IMAGE_SETS) {
    const id = sourceId(set);
    if (map.getSource(id)) continue;
    const url = imageUrl(set, theme, 0);
    map.addSource(id, { type: 'image', url, coordinates: set.coordinates });
    map.addLayer(
      {
        id,
        type: 'raster',
        source: id,
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.92, 'raster-fade-duration': 0, 'raster-resampling': 'linear' },
      },
      beforeId && map.getLayer(beforeId) ? beforeId : undefined,
    );
    state.url[id] = url;
    state.visible[id] = false;
  }
}

/** Shows each hotspot's image for the current step, or hides it when the spot is dry or flood is off. */
export function updateFloodImages(map: MapLibreMap, show: boolean, spots: FloodSpot[], step: number): void {
  const state = stateByMap.get(map);
  if (!state) return;
  for (const set of IMAGE_SETS) {
    const id = sourceId(set);
    const source = map.getSource(id) as ImageSource | undefined;
    if (!source || !map.getLayer(id)) continue;
    const spot = spots.find((s) => s.n === set.spotName);
    const visible = show && Boolean(spot && (spot.d[step] ?? 0) > 0);
    if (visible) {
      const url = imageUrl(set, state.theme, step);
      if (state.url[id] !== url) {
        source.updateImage({ url, coordinates: set.coordinates });
        state.url[id] = url;
      }
    }
    if (state.visible[id] !== visible) {
      map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
      state.visible[id] = visible;
    }
  }
}
