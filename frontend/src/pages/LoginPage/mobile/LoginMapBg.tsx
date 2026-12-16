import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import maplibreCss from 'maplibre-gl/dist/maplibre-gl.css?inline';
import { spots } from '../../../data/floodSpots';
import { HOME_CAMERA, MAP_STYLES, supportsWebGL } from '../../../lib/map/constants';
import { ensureFloodLayers, updateFlood } from '../../../lib/map/floodLayer';

const FLOOD_COLORS = { safe: '#16a34a', watch: '#1aa3b3', avoid: '#0a5868' };

/** Real Phnom Penh MapLibre background with flood spots for the login screen. */
export function LoginMapBg() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!hostRef.current || !supportsWebGL()) return undefined;
    const map = new maplibregl.Map({
      container: hostRef.current,
      style: MAP_STYLES.light,
      center: HOME_CAMERA.center,
      zoom: HOME_CAMERA.zoom,
      pitch: HOME_CAMERA.pitch,
      bearing: HOME_CAMERA.bearing,
      interactive: false,
      attributionControl: false,
    });
    map.on('load', () => {
      ensureFloodLayers(map);
      updateFlood(map, { show: true, colors: FLOOD_COLORS, spots, step: 0, selectedIndex: -1 });
    });
    return () => map.remove();
  }, []);

  return (
    <>
      <style>{maplibreCss}</style>
      <div className="m-bg-live" ref={hostRef} />
    </>
  );
}
