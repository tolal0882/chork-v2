import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import type { LatLng } from '../../types';

export interface MarkerOptions {
  title?: string;
  click?: () => void;
  z?: number;
  offset?: [number, number];
}

/** DOM markers (flood labels, pins, route bubbles, the rider). */
export function createMarkerManager(getMap: () => MapLibreMap | null) {
  let markers: Marker[] = [];

  function add(latLng: LatLng, html: string, options: MarkerOptions = {}): Marker | null {
    const map = getMap();
    if (!map) return null;
    const element = document.createElement('div');
    element.className = 'chk-marker';
    element.innerHTML = html;
    if (options.title) {
      element.title = options.title;
      element.setAttribute('aria-label', options.title);
    }
    const { click } = options;
    if (click) {
      element.tabIndex = 0;
      element.setAttribute('role', 'button');
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        click();
      });
      element.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          click();
        }
      });
    }
    element.style.zIndex = String(options.z || 0);
    const marker = new maplibregl.Marker({
      element,
      anchor: 'center',
      offset: options.offset || [0, 0],
      pitchAlignment: 'viewport',
      rotationAlignment: 'viewport',
    })
      .setLngLat([latLng[1], latLng[0]])
      .addTo(map);
    markers.push(marker);
    return marker;
  }

  function clear(): void {
    markers.forEach((marker) => {
      try {
        marker.remove();
      } catch {
        /* ignore */
      }
    });
    markers = [];
  }

  return { add, clear };
}

export type MarkerManager = ReturnType<typeof createMarkerManager>;
