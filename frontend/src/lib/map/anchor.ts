import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * Overlay anchor: above the basemap's 3D massing and road network but below the
 * label symbols, so flood/rain paint streets without covering place names.
 */
function firstSymbolId(map: MapLibreMap): string | undefined {
  try {
    return (map.getStyle().layers || []).find((layer) => layer.type === 'symbol')?.id;
  } catch {
    return undefined;
  }
}

export function labelAnchorId(map: MapLibreMap): string | undefined {
  try {
    const layers = map.getStyle().layers || [];
    let lastLine = -1;
    layers.forEach((layer, index) => {
      if (layer.type === 'line') lastLine = index;
    });
    if (lastLine >= 0) {
      const symbol = layers.slice(lastLine + 1).find((layer) => layer.type === 'symbol');
      if (symbol) return symbol.id;
    }
    return firstSymbolId(map);
  } catch {
    return undefined;
  }
}
