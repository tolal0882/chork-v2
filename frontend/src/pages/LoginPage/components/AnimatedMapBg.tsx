import { useEffect, useRef } from 'react';

interface Waypoint {
  x: number;
  y: number;
  angle: number; // radians
  scale: number;
}

/**
 * Custom high-DPI OSM-inspired animated Phnom Penh vector map background.
 * Renders rivers, parks, city blocks, multi-tier roads, roundabouts, animated safe route,
 * and counter-rotated labels/flood badges while smoothly rotating & gliding between locations.
 * Uses zero external map tiles or OSM servers.
 */
export function AnimatedMapBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Deterministic pseudo-random for rich OSM building footprints
    const rand = (seed: number) => {
      const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };

    // Pre-generate city blocks & building footprints in world coordinates (-900..900)
    const buildings: { x: number; y: number; w: number; h: number; tall: number }[] = [];
    for (let gx = -780; gx <= 460; gx += 76) {
      for (let gy = -680; gy <= 680; gy += 72) {
        // Skip river area on the right
        if (gx > 220 + Math.sin(gy * 0.005) * 60) continue;
        // Skip major parks
        if (Math.hypot(gx - 90, gy + 240) < 95) continue; // Wat Phnom
        if (Math.hypot(gx - 155, gy - 40) < 105) continue; // Royal Palace
        if (Math.hypot(gx - 110, gy - 205) < 75) continue; // Independence Monument
        for (let k = 0; k < 3; k++) {
          const seed = gx * 31 + gy * 17 + k * 7;
          const bx = gx + 10 + rand(seed) * 34;
          const by = gy + 10 + rand(seed + 1) * 30;
          const bw = 14 + rand(seed + 2) * 26;
          const bh = 12 + rand(seed + 3) * 22;
          const tall = 2 + rand(seed + 4) * 5;
          buildings.push({ x: bx, y: by, w: bw, h: bh, tall });
        }
      }
    }

    // Secondary street grid lines
    const minorStreets: [number, number, number, number][] = [];
    for (let x = -760; x <= 260; x += 76) {
      minorStreets.push([x, -700, x, 700]);
    }
    for (let y = -660; y <= 660; y += 72) {
      minorStreets.push([-800, y, 290, y]);
    }

    // Major Phnom Penh boulevards (OSM primary/trunk style)
    const majorRoads: { pts: [number, number][]; w: number; trunk?: boolean }[] = [
      // Russian Blvd (West -> East)
      { pts: [[-860, -230], [-420, -225], [-120, -230], [90, -240], [270, -255]], w: 12, trunk: true },
      // Monivong Blvd (North -> South)
      { pts: [[20, -760], [18, -320], [12, 10], [8, 360], [28, 760]], w: 12, trunk: true },
      // Norodom Blvd (North -> South)
      { pts: [[90, -760], [95, -240], [115, -30], [110, 205], [105, 520], [135, 760]], w: 11, trunk: true },
      // Sisowath Quay (Riverside)
      { pts: [[190, -740], [218, -320], [236, -40], [244, 210], [225, 560], [210, 760]], w: 10 },
      // Sihanouk Blvd (West -> East through Independence Monument)
      { pts: [[-780, 195], [-320, 202], [12, 204], [110, 205], [244, 210]], w: 11, trunk: true },
      // Mao Tse Toung Blvd (diagonal NW -> SE)
      { pts: [[-560, -480], [-290, -140], [-140, 140], [12, 340], [230, 480]], w: 10 },
      // St. 271 Ring Road
      { pts: [[-660, -520], [-540, -120], [-430, 260], [-190, 520], [190, 620]], w: 10 },
      // Chroy Changvar Bridge (East across Tonle Sap)
      { pts: [[160, -430], [340, -445], [560, -470]], w: 10, trunk: true },
      // Koh Pich Bridge
      { pts: [[244, 190], [335, 195], [410, 205]], w: 8 },
    ];

    // Animated Chrok safe route (Toul Kork -> Wat Phnom -> Norodom -> BKK1)
    const safeRoute: [number, number][] = [
      [-310, -225],
      [-120, -230],
      [18, -234],
      [90, -240],
      [115, -30],
      [110, 205],
      [12, 204],
      [12, 335],
    ];

    const landmarks: { x: number; y: number; name: string; sub?: string }[] = [
      { x: 90, y: -240, name: 'Wat Phnom' },
      { x: 165, y: -35, name: 'Royal Palace' },
      { x: 110, y: 205, name: 'Independence Monument' },
      { x: -240, y: -295, name: 'Toul Kork' },
      { x: 55, y: 310, name: 'BKK1' },
      { x: 245, y: -120, name: 'Sisowath Quay' },
      { x: -135, y: -70, name: 'Phsar Depo' },
      { x: 390, y: 200, name: 'Koh Pich' },
      { x: 485, y: -260, name: 'Chroy Changvar' },
    ];

    const floodPins: { x: number; y: number; text: string; kind: 'warn' | 'safe' | 'watch' }[] = [
      { x: -135, y: -70, text: '26 cm', kind: 'warn' },
      { x: 110, y: 205, text: '7 cm', kind: 'safe' },
      { x: 230, y: -155, text: '14 cm', kind: 'watch' },
      { x: -290, y: -225, text: '4 cm', kind: 'safe' },
    ];

    // Cinematic camera tour across 4 iconic Phnom Penh locations (smooth rotation + pan)
    const waypoints: Waypoint[] = [
      { x: -70, y: -175, angle: -0.22, scale: 1.15 },  // Wat Phnom & Toul Kork
      { x: 145, y: -35, angle: 0.34, scale: 1.24 },    // Royal Palace & Riverside
      { x: 75, y: 215, angle: 0.78, scale: 1.18 },     // Independence Monument & BKK1
      { x: -140, y: 40, angle: 0.16, scale: 1.12 },    // Phsar Depo & Central Grid
    ];

    const TOUR_DURATION_MS = 38_000;

    const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const sampleCamera = (elapsedMs: number): Waypoint => {
      if (reducedMotion) return waypoints[0];
      const norm = (elapsedMs % TOUR_DURATION_MS) / TOUR_DURATION_MS;
      const scaled = norm * waypoints.length;
      const idx = Math.floor(scaled) % waypoints.length;
      const nextIdx = (idx + 1) % waypoints.length;
      const localT = easeInOutSine(scaled - Math.floor(scaled));
      const a = waypoints[idx];
      const b = waypoints[nextIdx];
      return {
        x: lerp(a.x, b.x, localT),
        y: lerp(a.y, b.y, localT),
        angle: lerp(a.angle, b.angle, localT),
        scale: lerp(a.scale, b.scale, localT),
      };
    };

    const drawPath = (pts: [number, number][]) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    };

    const startTime = performance.now();

    const render = (now: number) => {
      const elapsed = now - startTime;
      const cam = sampleCamera(elapsed);
      const baseScale = Math.max(width, height) / 1050;
      const scale = baseScale * cam.scale;

      // OSM-style soft cartographic land background
      ctx.fillStyle = '#eef3f9';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width * 0.5, height * 0.44);
      ctx.scale(scale, scale);
      ctx.rotate(cam.angle);
      ctx.translate(-cam.x, -cam.y);

      // 1. Parks & green spaces (OSM park palette)
      const parks: [number, number, number, number][] = [
        [90, -240, 74, 58],   // Wat Phnom park
        [160, -35, 72, 92],   // Royal Palace gardens
        [155, 195, 90, 42],   // Hun Sen / Botum Park
        [-210, 65, 68, 52],   // Olympic Stadium grounds
        [435, -180, 120, 210],// Chroy Changvar greenery
      ];
      ctx.fillStyle = '#d7ecd8';
      parks.forEach(([px, py, rx, ry]) => {
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.12, 0, Math.PI * 2);
        ctx.fill();
      });

      // 2. Chaktomuk 4-river confluence (Tonle Sap, Mekong, Bassac)
      ctx.fillStyle = '#b9dcf8';
      ctx.strokeStyle = '#9ac6ee';
      ctx.lineWidth = 3;

      // Tonle Sap + Bassac channel
      ctx.beginPath();
      ctx.moveTo(215, -900);
      ctx.bezierCurveTo(245, -450, 260, -150, 275, 120);
      ctx.bezierCurveTo(285, 360, 255, 640, 240, 920);
      ctx.lineTo(355, 920);
      ctx.bezierCurveTo(370, 560, 380, 260, 390, 60);
      ctx.bezierCurveTo(420, -180, 385, -520, 345, -900);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Mekong widening to the East
      ctx.beginPath();
      ctx.moveTo(355, -20);
      ctx.bezierCurveTo(520, -90, 720, -260, 950, -380);
      ctx.lineTo(950, 520);
      ctx.bezierCurveTo(680, 350, 480, 230, 355, 150);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Koh Pich island
      ctx.fillStyle = '#eaf0f7';
      ctx.beginPath();
      ctx.ellipse(395, 200, 48, 86, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 3. Secondary OSM street grid
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#d8e1ee';
      ctx.lineWidth = 4.5;
      minorStreets.forEach(([x1, y1, x2, y2]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      });
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      minorStreets.forEach(([x1, y1, x2, y2]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      });

      // 4. Subtle 3D-shaded OSM building footprints
      buildings.forEach((b) => {
        ctx.fillStyle = '#d3deec';
        ctx.fillRect(b.x + b.tall * 0.55, b.y + b.tall * 0.65, b.w, b.h);
        ctx.fillStyle = '#e5edf7';
        ctx.fillRect(b.x, b.y, b.w, b.h);
      });

      // 5. Major Phnom Penh boulevards (casing + inner fill)
      majorRoads.forEach((r) => {
        ctx.strokeStyle = '#c4d2e4';
        ctx.lineWidth = r.w + 3;
        drawPath(r.pts);
        ctx.strokeStyle = r.trunk ? '#fff7d6' : '#ffffff';
        ctx.lineWidth = r.w;
        drawPath(r.pts);
      });

      // Roundabouts (Wat Phnom & Independence Monument)
      [
        [90, -240, 22],
        [110, 205, 18],
      ].forEach(([rx, ry, rad]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx.fillStyle = '#d7ecd8';
        ctx.fill();
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#c4d2e4';
        ctx.stroke();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = '#fff7d6';
        ctx.stroke();
      });

      // 6. Soft pulsing flood-risk zones
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 0.0028);
      [
        { x: -135, y: -70, r: 42, color: 'rgba(245, 158, 11,' },
        { x: 230, y: -155, r: 34, color: 'rgba(59, 130, 246,' },
      ].forEach((z) => {
        const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r + pulse * 14);
        g.addColorStop(0, `${z.color} 0.30)`);
        g.addColorStop(1, `${z.color} 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r + pulse * 14, 0, Math.PI * 2);
        ctx.fill();
      });

      // 7. Animated glowing Chrok blue safe route
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 10;
      drawPath(safeRoute);
      ctx.strokeStyle = '#0063fc';
      ctx.lineWidth = 5.5;
      drawPath(safeRoute);

      // Moving rider pulse along safeRoute
      const routeProgress = reducedMotion ? 0.35 : ((elapsed % 12_000) / 12_000);
      const segCount = safeRoute.length - 1;
      const segF = routeProgress * segCount;
      const sIdx = Math.min(segCount - 1, Math.floor(segF));
      const st = segF - sIdx;
      const rx = lerp(safeRoute[sIdx][0], safeRoute[sIdx + 1][0], st);
      const ry = lerp(safeRoute[sIdx][1], safeRoute[sIdx + 1][1], st);

      ctx.beginPath();
      ctx.arc(rx, ry, 13 + pulse * 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 99, 252, 0.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0063fc';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // 8. Counter-rotated OSM landmark labels (always stay upright!)
      ctx.font = '600 11.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      landmarks.forEach((lm) => {
        ctx.save();
        ctx.translate(lm.x, lm.y);
        ctx.rotate(-cam.angle);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.strokeText(lm.name, 0, 0);
        ctx.fillStyle = '#334663';
        ctx.fillText(lm.name, 0, 0);
        ctx.restore();
      });

      // 9. Counter-rotated floating Chrok flood-depth pills
      floodPins.forEach((pin) => {
        ctx.save();
        ctx.translate(pin.x, pin.y - 18);
        ctx.rotate(-cam.angle);
        const bg = pin.kind === 'warn' ? '#fde3c4' : pin.kind === 'watch' ? '#fef3c7' : '#ffffff';
        const fg = pin.kind === 'warn' ? '#7a3c06' : pin.kind === 'watch' ? '#92400e' : '#0f1b33';
        const dot = pin.kind === 'warn' ? '#ea580c' : pin.kind === 'watch' ? '#f59e0b' : '#16a34a';
        const pillW = 62;
        const pillH = 24;
        ctx.shadowColor = 'rgba(15, 27, 51, 0.16)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 12);
        ctx.fill();
        ctx.shadowColor = 'transparent';

        ctx.beginPath();
        ctx.arc(-pillW / 2 + 12, 0, 4, 0, Math.PI * 2);
        ctx.fillStyle = dot;
        ctx.fill();

        ctx.font = '700 11px Inter, system-ui, sans-serif';
        ctx.fillStyle = fg;
        ctx.textAlign = 'left';
        ctx.fillText(pin.text, -pillW / 2 + 21, 0.5);
        ctx.restore();
      });

      ctx.restore();

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="m-bg" aria-hidden="true">
      <div className="m-bg-stage">
        <canvas ref={canvasRef} className="m-bg-canvas" />
      </div>
      <div className="m-bg-tint" />
      <div className="m-orb blue" />
      <div className="m-orb teal" />
    </div>
  );
}
