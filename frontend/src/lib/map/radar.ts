import type { CanvasSource, Map as MapLibreMap } from 'maplibre-gl';
import type { RainCell } from '../../types';
import { labelAnchorId } from './anchor';
import { LIVE_WEATHER, RADAR_BOUNDS, RADAR_COORDS, RADAR_OPACITY } from './constants';

const SIZE = 512;

/**
 * Live rotating & drifting storm cloud radar powered by a MapLibre CanvasSource.
 * Uses real Open-Meteo wind speed, wind direction, cloud cover, and forecast step intensity
 * to rotate cloud vortices and drift rain bands smoothly across Greater Phnom Penh.
 */
export function createRadar(cells: RainCell[]) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;

  let activeStep = 0;
  let visible = false;
  let lastDrawTs = 0;
  let startTs = 0;

  const [[south, west], [north, east]] = RADAR_BOUNDS;
  const px = (lon: number) => ((lon - west) / (east - west)) * SIZE;
  const py = (lat: number) => ((north - lat) / (north - south)) * SIZE;

  function drawFrame(timestamp: number): void {
    if (!startTs) startTs = timestamp;
    const elapsedSec = (timestamp - startTs) / 1000;
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Wind blows *from* windDirDeg toward (windDirDeg + 180)
    const blowRad = ((LIVE_WEATHER.windDirDeg + 180) * Math.PI) / 180;
    const windFactor = 0.6 + Math.min(2.4, LIVE_WEATHER.windSpeedKmh / 10);
    const driftSpeed = 6.5 * windFactor;
    const vx = Math.sin(blowRad) * driftSpeed;
    const vy = -Math.cos(blowRad) * driftSpeed;

    // Advance forward along wind vector by forecast step (+0, +15m, +30m, +45m, +60m)
    const stepShiftX = vx * activeStep * 5.2;
    const stepShiftY = vy * activeStep * 5.2;

    const rainMm = LIVE_WEATHER.stepsMmPerHr[activeStep] ?? 0;
    const coverBoost = Math.max(0.55, Math.min(1.25, LIVE_WEATHER.cloudCoverPct / 65 + rainMm * 0.08));
    const heavyRain = rainMm >= 4;

    const wrap = (val: number) => ((val % SIZE) + SIZE) % SIZE;

    cells.forEach((cell, idx) => {
      const baseX = px(cell.lon) + vx * elapsedSec + stepShiftX + Math.sin(elapsedSec * 0.35 + cell.ph) * 8;
      const baseY = py(cell.lat) + vy * elapsedSec + stepShiftY + Math.cos(elapsedSec * 0.28 + idx) * 6;
      const cx = wrap(baseX);
      const cy = wrap(baseY);
      const spin = (idx % 2 === 0 ? 1 : -1) * (elapsedSec * (0.28 + (idx % 3) * 0.09) + cell.ph + activeStep * 0.45);
      const baseR = cell.r * 74 * coverBoost;

      // Draw rotated multi-lobe cloud + rain core (with wrap-around tiling on edges)
      for (const ox of [-SIZE, 0, SIZE]) {
        for (const oy of [-SIZE, 0, SIZE]) {
          const tx = cx + ox;
          const ty = cy + oy;
          if (tx < -baseR * 1.6 || tx > SIZE + baseR * 1.6 || ty < -baseR * 1.6 || ty > SIZE + baseR * 1.6) {
            continue;
          }
          ctx.save();
          ctx.translate(tx, ty);
          ctx.rotate(spin);

          // Asymmetric wispy rotating outer cloud lobes
          for (let lobe = 0; lobe < 3; lobe++) {
            const ang = (lobe * Math.PI * 2) / 3;
            const lx = Math.cos(ang) * baseR * 0.32;
            const ly = Math.sin(ang) * baseR * 0.22;
            const lr = baseR * (0.72 + lobe * 0.08);
            const cloudGrad = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
            if (heavyRain) {
              cloudGrad.addColorStop(0, 'rgba(66, 138, 255, 0.56)');
              cloudGrad.addColorStop(0.5, 'rgba(45, 195, 198, 0.34)');
              cloudGrad.addColorStop(1, 'rgba(45, 195, 198, 0)');
            } else {
              cloudGrad.addColorStop(0, 'rgba(130, 178, 245, 0.48)');
              cloudGrad.addColorStop(0.55, 'rgba(92, 168, 232, 0.26)');
              cloudGrad.addColorStop(1, 'rgba(92, 168, 232, 0)');
            }
            ctx.fillStyle = cloudGrad;
            ctx.beginPath();
            ctx.ellipse(lx, ly, lr, lr * 0.68, ang * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Inner convective storm core
          const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, baseR * 0.52);
          coreGrad.addColorStop(0, heavyRain ? 'rgba(37, 99, 235, 0.72)' : 'rgba(56, 189, 248, 0.54)');
          coreGrad.addColorStop(0.55, 'rgba(55, 200, 190, 0.28)');
          coreGrad.addColorStop(1, 'rgba(55, 200, 190, 0)');
          ctx.fillStyle = coreGrad;
          ctx.beginPath();
          ctx.arc(0, 0, baseR * 0.52, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }
      }
    });
  }

  function syncPlaying(map: MapLibreMap): void {
    const source = map.getSource('chrok-radar') as CanvasSource | undefined;
    if (!source) return;
    if (visible) source.play();
    else source.pause();
  }

  function ensureLayer(map: MapLibreMap, step: number): void {
    activeStep = Math.max(0, Math.min(4, step));
    if (!map.getSource('chrok-radar')) {
      drawFrame(performance.now());
      map.addSource('chrok-radar', {
        type: 'canvas',
        canvas,
        coordinates: RADAR_COORDS,
        animate: visible,
      });
    }
    const opacity = RADAR_OPACITY[activeStep] ?? RADAR_OPACITY[0];
    if (!map.getLayer('chrok-radar')) {
      map.addLayer(
        { id: 'chrok-radar', type: 'raster', source: 'chrok-radar', paint: { 'raster-opacity': opacity } },
        labelAnchorId(map),
      );
    } else {
      map.setPaintProperty('chrok-radar', 'raster-opacity', opacity);
    }
    syncPlaying(map);
  }

  function setVisible(map: MapLibreMap, show: boolean, step: number): void {
    visible = show;
    activeStep = Math.max(0, Math.min(4, step));
    if (!show) {
      if (map.getLayer('chrok-radar')) map.setLayoutProperty('chrok-radar', 'visibility', 'none');
      syncPlaying(map);
      return;
    }
    if (!map.getSource('chrok-radar')) ensureLayer(map, activeStep);
    drawFrame(performance.now());
    lastDrawTs = performance.now();
    if (map.getLayer('chrok-radar')) {
      map.setLayoutProperty('chrok-radar', 'visibility', 'visible');
      map.setPaintProperty('chrok-radar', 'raster-opacity', RADAR_OPACITY[activeStep] ?? RADAR_OPACITY[0]);
    }
    syncPlaying(map);
  }

  function tick(map: MapLibreMap | null, timestamp: number): void {
    if (!visible || !map || !map.getSource('chrok-radar')) return;
    if (timestamp - lastDrawTs < 75) return;
    lastDrawTs = timestamp;
    drawFrame(timestamp);
  }

  const reset = (): void => {
    lastDrawTs = 0;
  };

  return { ensureLayer, reset, setVisible, tick };
}
