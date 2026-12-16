import type { ImageSource, Map as MapLibreMap } from 'maplibre-gl';
import type { RainCell } from '../../types';
import { labelAnchorId } from './anchor';
import { RADAR_BOUNDS, RADAR_COORDS, RADAR_OPACITY } from './constants';

/** Rain radar: a canvas image of the storm cells, one frame per forecast step. */
export function createRadar(cells: RainCell[]) {
  const frames: Record<number, string> = {};
  let shownStep = -1;

  function frameUrl(step: number): string {
    if (frames[step]) return frames[step];
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d')!;
    const [[south, west], [north, east]] = RADAR_BOUNDS;
    const px = (lon: number) => ((lon - west) / (east - west)) * 512;
    const py = (lat: number) => ((north - lat) / (north - south)) * 512;
    cells.forEach((cell) => {
      const cx = px(cell.lon + step * 0.0065 + cell.ph * 0.0006);
      const cy = py(cell.lat);
      const radius = cell.r * 64;
      const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, 'rgba(76,150,255,.66)');
      gradient.addColorStop(0.42, 'rgba(55,200,190,.42)');
      gradient.addColorStop(1, 'rgba(55,200,190,0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(cx, cy, radius, 0, Math.PI * 2);
      context.fill();
    });
    frames[step] = canvas.toDataURL();
    return frames[step];
  }

  function ensureLayer(map: MapLibreMap, step: number): void {
    if (!map.getSource('chrok-radar')) {
      map.addSource('chrok-radar', { type: 'image', url: frameUrl(step), coordinates: RADAR_COORDS });
      shownStep = step;
    }
    if (!map.getLayer('chrok-radar')) {
      map.addLayer(
        { id: 'chrok-radar', type: 'raster', source: 'chrok-radar', paint: { 'raster-opacity': RADAR_OPACITY[step] } },
        labelAnchorId(map),
      );
    } else {
      map.setPaintProperty('chrok-radar', 'raster-opacity', RADAR_OPACITY[step]);
    }
  }

  function removeLayer(map: MapLibreMap): void {
    try {
      if (map.getLayer('chrok-radar')) map.removeLayer('chrok-radar');
      if (map.getSource('chrok-radar')) map.removeSource('chrok-radar');
    } catch {
      /* already gone */
    }
  }

  function setVisible(map: MapLibreMap, show: boolean, step: number): void {
    if (!show) {
      if (map.getLayer('chrok-radar')) map.setLayoutProperty('chrok-radar', 'visibility', 'none');
      return;
    }
    if (!map.getSource('chrok-radar')) ensureLayer(map, step);
    if (shownStep !== step) {
      const source = map.getSource('chrok-radar') as ImageSource | undefined;
      try {
        if (source && typeof source.updateImage === 'function') {
          source.updateImage({ url: frameUrl(step), coordinates: RADAR_COORDS });
          shownStep = step;
        } else {
          removeLayer(map);
          ensureLayer(map, step);
        }
      } catch {
        removeLayer(map);
        try {
          ensureLayer(map, step);
        } catch {
          /* ignore */
        }
      }
    }
    if (map.getLayer('chrok-radar')) {
      map.setLayoutProperty('chrok-radar', 'visibility', 'visible');
      map.setPaintProperty('chrok-radar', 'raster-opacity', RADAR_OPACITY[step]);
    }
  }

  /** Call after a style swap: the source is gone and must be re-added. */
  const reset = (): void => {
    shownStep = -1;
  };

  return { ensureLayer, reset, setVisible };
}
