import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import maplibreCss from 'maplibre-gl/dist/maplibre-gl.css?inline';
import { spots } from '../../../data/floodSpots';
import { HOME_CAMERA, MAP_STYLES, supportsWebGL } from '../../../lib/map/constants';
import { ensureFloodLayers, updateFlood } from '../../../lib/map/floodLayer';

const WIDE_QUERY = '(min-width: 768px) and (min-height: 600px)';
const FLOOD_COLORS = { safe: '#16a34a', watch: '#1aa3b3', avoid: '#0a5868' };

/** Real Phnom Penh MapLibre background for iPad and Laptop login screens. */
export function LoginMapBg() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(() => typeof matchMedia === 'function' && matchMedia(WIDE_QUERY).matches);

  useEffect(() => {
    const query = matchMedia(WIDE_QUERY);
    const sync = () => setWide(query.matches);
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!wide || !hostRef.current || !supportsWebGL()) return undefined;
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
  }, [wide]);

  if (!wide) return null;
  return (
    <>
      <style>{maplibreCss}</style>
      <div className="m-bg-live" ref={hostRef} />
    </>
  );
}
