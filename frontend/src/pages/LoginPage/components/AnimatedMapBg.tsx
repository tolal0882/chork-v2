import { useEffect, useRef, useState } from 'react';

interface Waypoint {
  x: number;
  y: number;
  angle: number;
  scale: number;
}

// Persistent module-level epoch so the animation NEVER resets across screen or card switches.
const TOUR_EPOCH_MS = typeof performance !== 'undefined' ? performance.now() : 0;

const STORY_BEATS = [
  {
    badge: '26 cm · Flooded',
    badgeKind: 'warn' as const,
    km: 'ភ្លៀងខ្លាំង ផ្លូវលិចទឹក — ជួយរុញម៉ូតូគ្នាកាត់ទឹក',
    en: 'Heavy rain floods the street — riders step in to push a stalled moto.',
  },
  {
    badge: 'AI · Dry Bypass',
    badgeKind: 'info' as const,
    km: 'Chrok ព្យាករណ៍ផ្លូវលិចទឹក និងរកផ្លូវស្ងួតជូនអ្នក',
    en: 'Chrok predicts the flood ahead and lights up a dry bypass route.',
  },
  {
    badge: '7 cm · Safe Route',
    badgeKind: 'safe' as const,
    km: 'ជិះដោយសុវត្ថិភាព មិនបាច់រុញម៉ូតូកាត់ទឹកទៀតទេ',
    en: 'Cruise dry & safe across Phnom Penh — never stranded again.',
  },
];

const STORY_CYCLE_MS = 18_000;

/**
 * Custom high-DPI OSM-inspired animated Phnom Penh vector map background
 * with an animated mini-scene of riders pushing a motorbike through a flooded street
 * and a looping 3-beat Khmer/English short story. Uses zero external OSM tiles.
 */
export function AnimatedMapBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [beatIdx, setBeatIdx] = useState(0);

  useEffect(() => {
    const syncBeat = () => {
      const elapsed = Math.max(0, performance.now() - TOUR_EPOCH_MS);
      const p = (elapsed % STORY_CYCLE_MS) / STORY_CYCLE_MS;
      const next = p < 0.42 ? 0 : p < 0.70 ? 1 : 2;
      setBeatIdx((prev) => (prev === next ? prev : next));
    };
    syncBeat();
    const timer = window.setInterval(syncBeat, 400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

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

    const rand = (seed: number) => {
      const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };

    // Dense OSM-style city blocks & building footprints
    const buildings: { x: number; y: number; w: number; h: number; tall: number }[] = [];
    for (let gx = -860; gx <= 560; gx += 74) {
      for (let gy = -760; gy <= 760; gy += 70) {
        if (gx > 218 + Math.sin(gy * 0.005) * 58 && gx < 370) continue;
        if (gx > 470 && gy > -120 && gy < 460) continue;
        if (Math.hypot(gx - 90, gy + 240) < 92) continue;
        if (Math.hypot(gx - 155, gy - 40) < 100) continue;
        if (Math.hypot(gx - 110, gy - 205) < 72) continue;
        for (let k = 0; k < 3; k++) {
          const seed = gx * 31 + gy * 17 + k * 7;
          const bx = gx + 9 + rand(seed) * 34;
          const by = gy + 9 + rand(seed + 1) * 30;
          const bw = 13 + rand(seed + 2) * 26;
          const bh = 11 + rand(seed + 3) * 22;
          const tall = 2 + rand(seed + 4) * 5.5;
          buildings.push({ x: bx, y: by, w: bw, h: bh, tall });
        }
      }
    }

    const minorStreets: [number, number, number, number][] = [];
    for (let x = -840; x <= 250; x += 74) minorStreets.push([x, -760, x, 760]);
    for (let y = -740; y <= 740; y += 70) minorStreets.push([-860, y, 285, y]);
    for (let x = 400; x <= 580; x += 68) minorStreets.push([x, -740, x, -160]);
    for (let y = -700; y <= -180; y += 70) minorStreets.push([380, y, 620, y]);

    const majorRoads: { pts: [number, number][]; w: number; trunk?: boolean }[] = [
      { pts: [[-920, -230], [-420, -225], [-120, -230], [90, -240], [270, -255]], w: 12.5, trunk: true },
      { pts: [[20, -820], [18, -320], [12, 10], [8, 360], [28, 820]], w: 12.5, trunk: true },
      { pts: [[90, -820], [95, -240], [115, -30], [110, 205], [105, 520], [135, 820]], w: 11.5, trunk: true },
      { pts: [[185, -800], [218, -320], [236, -40], [244, 210], [225, 560], [208, 820]], w: 10 },
      { pts: [[-840, 195], [-320, 202], [12, 204], [110, 205], [244, 210]], w: 11.5, trunk: true },
      { pts: [[-620, -520], [-290, -140], [-140, 140], [12, 340], [230, 500]], w: 10.5 },
      { pts: [[-700, -540], [-560, -120], [-440, 260], [-190, 540], [210, 640]], w: 10.5 },
      { pts: [[160, -430], [340, -445], [485, -470], [560, -760]], w: 10.5, trunk: true },
      { pts: [[244, 190], [335, 195], [400, 205], [392, 285]], w: 8.5 },
      { pts: [[-740, -78], [-320, -74], [-135, -70], [12, -68], [236, -65]], w: 9.5 },
    ];

    const safeRoute: [number, number][] = [
      [-420, -225], [-240, -228], [-120, -230], [18, -234], [90, -240],
      [115, -30], [110, 205], [12, 204], [12, 340], [105, 520],
    ];
    const altRoute: [number, number][] = [
      [160, -430], [218, -320], [236, -40], [244, 210], [335, 195], [400, 205],
    ];
    const thirdRoute: [number, number][] = [
      [-560, -120], [-320, -74], [-135, -70], [12, -68], [18, -234], [90, -240],
    ];

    const landmarks: { x: number; y: number; name: string }[] = [
      { x: 90, y: -240, name: 'Wat Phnom' },
      { x: 165, y: -35, name: 'Royal Palace' },
      { x: 110, y: 205, name: 'Independence Monument' },
      { x: -245, y: -295, name: 'Toul Kork' },
      { x: 58, y: 315, name: 'BKK1' },
      { x: 245, y: -130, name: 'Sisowath Quay' },
      { x: -135, y: -70, name: 'Phsar Depo' },
      { x: -215, y: 70, name: 'Olympic Stadium' },
      { x: 395, y: 200, name: 'Koh Pich' },
      { x: 485, y: -310, name: 'Chroy Changvar' },
      { x: -380, y: 205, name: 'Tuol Tompoung' },
    ];

    const floodPins: { x: number; y: number; text: string; kind: 'warn' | 'safe' | 'watch' }[] = [
      { x: -135, y: -70, text: '26 cm', kind: 'warn' },
      { x: 110, y: 205, text: '7 cm', kind: 'safe' },
      { x: 230, y: -155, text: '14 cm', kind: 'watch' },
      { x: -290, y: -225, text: '4 cm', kind: 'safe' },
      { x: -215, y: 70, text: '19 cm', kind: 'warn' },
      { x: 395, y: 185, text: '5 cm', kind: 'safe' },
    ];

    const TAU = Math.PI * 2;
    const waypoints: Waypoint[] = [
      { x: -150, y: -220, angle: 0.00 * TAU, scale: 1.14 },
      { x: 90,   y: -240, angle: 0.12 * TAU, scale: 1.24 },
      { x: 240,  y: -110, angle: 0.25 * TAU, scale: 1.20 },
      { x: 180,  y: 25,   angle: 0.37 * TAU, scale: 1.26 },
      { x: 340,  y: 195,  angle: 0.50 * TAU, scale: 1.18 },
      { x: 95,   y: 235,  angle: 0.63 * TAU, scale: 1.24 },
      { x: -175, y: 110,  angle: 0.76 * TAU, scale: 1.16 },
      { x: -260, y: -85,  angle: 0.88 * TAU, scale: 1.15 },
    ];

    const TOUR_DURATION_MS = 76_000;
    const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const sampleCamera = (elapsedMs: number): Waypoint => {
      const norm = (elapsedMs % TOUR_DURATION_MS) / TOUR_DURATION_MS;
      const scaled = norm * waypoints.length;
      const idx = Math.floor(scaled) % waypoints.length;
      const nextIdx = (idx + 1) % waypoints.length;
      const localT = easeInOutSine(scaled - Math.floor(scaled));
      const a = waypoints[idx];
      const b = waypoints[nextIdx];
      const bAngle = nextIdx === 0 ? TAU : b.angle;
      return {
        x: lerp(a.x, b.x, localT),
        y: lerp(a.y, b.y, localT),
        angle: lerp(a.angle, bAngle, localT),
        scale: lerp(a.scale, b.scale, localT),
      };
    };

    const drawPath = (pts: [number, number][]) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    };

    const sampleRoutePt = (pts: [number, number][], progress: number): [number, number] => {
      const segCount = pts.length - 1;
      const segF = (progress % 1) * segCount;
      const idx = Math.min(segCount - 1, Math.floor(segF));
      const t = segF - idx;
      return [lerp(pts[idx][0], pts[idx + 1][0], t), lerp(pts[idx][1], pts[idx + 1][1], t)];
    };

    /**
     * Draws the animated Phnom Penh story vignette:
     * Beat 0 (0..0.42): Heavy rain & flood puddle — helper leans in and pushes a stalled motorbike through splashing water.
     * Beat 1 (0.42..0.70): Chrok blue AI radar sweeps across the flooded road and highlights a dry bypass.
     * Beat 2 (0.70..1.00): Water recedes; the helper waves as the motorbike smoothly accelerates onto the dry blue route!
     */
    const drawPushMotoStory = (elapsed: number, cx: number, cy: number, sc: number) => {
      const p = (elapsed % STORY_CYCLE_MS) / STORY_CYCLE_MS;
      const inFlood = p < 0.42;
      const inScan = p >= 0.42 && p < 0.70;
      const inCruise = p >= 0.70;

      // Smooth horizontal motion across the stage
      const travel = inFlood
        ? lerp(-68, -6, p / 0.42)
        : inScan
          ? lerp(-6, 16, (p - 0.42) / 0.28)
          : lerp(16, 118, easeInOutSine((p - 0.70) / 0.30));

      const floodAlpha = inFlood ? 1 : inScan ? 1 - (p - 0.42) / 0.28 : 0;
      const stride = Math.sin(elapsed * 0.0105);
      const bob = inFlood ? Math.abs(stride) * 2.2 : inCruise ? Math.sin(elapsed * 0.025) * 1.1 : 0.6;
      const wheelRot = elapsed * (inCruise ? 0.022 : 0.0045);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);

      // Soft frosted diorama road strip
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.beginPath();
      ctx.roundRect(-142, -52, 284, 96, 26);
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.stroke();

      // Clip inside vignette pill
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-142, -52, 284, 96, 26);
      ctx.clip();

      // Road asphalt band
      ctx.fillStyle = inCruise ? '#dbeafe' : '#d5dfed';
      ctx.fillRect(-142, 14, 284, 34);
      // Dashed lane markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 12]);
      ctx.lineDashOffset = inCruise ? -(elapsed * 0.09) : -(elapsed * 0.018);
      ctx.beginPath();
      ctx.moveTo(-142, 28);
      ctx.lineTo(142, 28);
      ctx.stroke();
      ctx.setLineDash([]);

      // Floodwater puddle overlay (Beats 0 & 1)
      if (floodAlpha > 0.02) {
        ctx.fillStyle = `rgba(56, 152, 236, ${0.34 * floodAlpha})`;
        ctx.fillRect(-142, 16, 284, 32);

        // Animated water surface wave
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.58 * floodAlpha})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let wx = -142; wx <= 142; wx += 8) {
          const wy = 18 + Math.sin(wx * 0.09 + elapsed * 0.007) * 2;
          if (wx === -142) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();

        // Diagonal rain streaks
        ctx.strokeStyle = `rgba(37, 99, 235, ${0.26 * floodAlpha})`;
        ctx.lineWidth = 1.3;
        for (let i = 0; i < 16; i++) {
          const rx = ((i * 23 + elapsed * 0.06) % 300) - 150;
          const ry = ((i * 31 + elapsed * 0.14) % 98) - 52;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 5, ry + 11);
          ctx.stroke();
        }
      }

      // Chrok AI radar scan sweep (Beat 1)
      if (inScan) {
        const sp = (p - 0.42) / 0.28;
        const rad = 16 + sp * 115;
        ctx.strokeStyle = `rgba(0, 99, 252, ${0.55 * (1 - sp)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(travel + 12, 4, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Dry blue Chrok route glow (Beat 2)
      if (inCruise) {
        ctx.strokeStyle = 'rgba(0, 99, 252, 0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-142, 26);
        ctx.lineTo(142, 26);
        ctx.stroke();
      }

      // --- HELPER PERSON PUSHING FROM BEHIND ---
      const helperX = inCruise ? -12 : travel - 34;
      const helperY = 12 - (inFlood ? Math.abs(stride) * 1.8 : 0);
      ctx.save();
      ctx.translate(helperX, helperY);

      // Helper legs wading in water
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      const legSwing = inFlood ? stride * 7 : 0;
      ctx.beginPath();
      ctx.moveTo(-2, 4);
      ctx.lineTo(-4 - legSwing, 15);
      ctx.moveTo(2, 4);
      ctx.lineTo(5 + legSwing, 15);
      ctx.stroke();

      // Helper torso (teal raincoat leaning forward to push)
      const lean = inFlood ? 0.34 : inScan ? 0.14 : -0.05;
      ctx.save();
      ctx.rotate(lean);
      ctx.fillStyle = '#0d9488';
      ctx.beginPath();
      ctx.roundRect(-7, -14, 13, 19, 6);
      ctx.fill();

      // Helper arms: pushing the moto in Beat 0/1, waving happily in Beat 2!
      ctx.strokeStyle = '#14b8a6';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      if (inCruise) {
        const wave = Math.sin(elapsed * 0.018) * 5;
        ctx.moveTo(3, -10);
        ctx.lineTo(10, -22 + wave);
      } else {
        ctx.moveTo(4, -9);
        ctx.lineTo(22, -5);
      }
      ctx.stroke();

      // Helper head + white cap/helmet
      ctx.fillStyle = '#f5cfa0';
      ctx.beginPath();
      ctx.arc(1, -20, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.arc(1, -21.5, 5.8, Math.PI, TAU);
      ctx.fill();
      ctx.restore();
      ctx.restore();

      // --- MOTORBIKE + RIDER #1 ---
      ctx.save();
      ctx.translate(travel + 6, 12 - bob);

      // Speed trail lines when cruising dry (Beat 2)
      if (inCruise) {
        ctx.strokeStyle = 'rgba(0, 99, 252, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-36, -6);
        ctx.lineTo(-56, -6);
        ctx.moveTo(-32, 2);
        ctx.lineTo(-48, 2);
        ctx.stroke();
      }

      // Wheels (rear & front)
      [-15, 16].forEach((wx) => {
        ctx.save();
        ctx.translate(wx, 10);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.2;
        ctx.rotate(wheelRot);
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(4, 0);
        ctx.moveTo(0, -4);
        ctx.lineTo(0, 4);
        ctx.stroke();
        ctx.restore();
      });

      // Moto body & step-through frame (Cambodian scooter/Dream style)
      ctx.fillStyle = '#0063fc';
      ctx.beginPath();
      ctx.moveTo(-22, 1);
      ctx.lineTo(-4, 1);
      ctx.lineTo(5, 7);
      ctx.lineTo(13, -7);
      ctx.lineTo(20, -6);
      ctx.lineTo(18, 8);
      ctx.lineTo(-18, 9);
      ctx.closePath();
      ctx.fill();

      // Seat + rear grab bar (where helper pushes!)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-19, -4, 18, 5, 2.5);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-20, -2);
      ctx.lineTo(-24, -2);
      ctx.stroke();

      // Handlebars & headlight beam
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(13, -7);
      ctx.lineTo(10, -14);
      ctx.stroke();
      ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.beginPath();
      ctx.moveTo(20, -6);
      ctx.lineTo(40, -12);
      ctx.lineTo(40, 2);
      ctx.closePath();
      ctx.fill();

      // Rider #1 sitting on moto (yellow raincoat + blue helmet)
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-10, -20, 12, 17, 5);
      ctx.fill();
      // Rider arm holding handlebars
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(10, -13);
      ctx.stroke();
      // Rider leg
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(-4, -3);
      ctx.lineTo(4, 3);
      ctx.lineTo(3, 9);
      ctx.stroke();
      // Rider head + blue helmet
      ctx.fillStyle = '#f5cfa0';
      ctx.beginPath();
      ctx.arc(-3, -25, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0063fc';
      ctx.beginPath();
      ctx.arc(-3, -26.2, 5.8, Math.PI * 0.9, TAU * 1.05);
      ctx.fill();
      ctx.restore();

      // Splashing water droplets around boots & wheels in flood (Beats 0 & 1)
      if (floodAlpha > 0.08) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * floodAlpha})`;
        for (let s = 0; s < 6; s++) {
          const sp = ((elapsed * 0.005 + s * 0.19) % 1);
          const sx = travel - 24 + s * 10 + Math.cos(s * 2.1) * sp * 10;
          const sy = 19 - Math.sin(sp * Math.PI) * 11;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.8 * (1 - sp * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
      ctx.restore();
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, now - TOUR_EPOCH_MS);
      const cam = sampleCamera(elapsed);
      const isPortraitPhone = height > width && width < 768;
      const baseScale = isPortraitPhone ? Math.max(width, height) / 1280 : Math.max(width, height) / 1060;
      const scale = baseScale * cam.scale;

      ctx.fillStyle = '#eef3f9';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width * 0.5, isPortraitPhone ? height * 0.22 : height * 0.44);
      ctx.scale(scale, scale);
      ctx.rotate(cam.angle);
      ctx.translate(-cam.x, -cam.y);

      // 1. Parks & green spaces
      const parks: [number, number, number, number][] = [
        [90, -240, 74, 58], [160, -35, 74, 94], [155, 195, 92, 44],
        [-215, 70, 70, 54], [445, -240, 125, 220], [-360, 290, 68, 48],
      ];
      ctx.fillStyle = '#d7ecd8';
      parks.forEach(([px, py, rx, ry]) => {
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.12, 0, TAU);
        ctx.fill();
      });

      // 2. Chaktomuk 4-river confluence
      ctx.fillStyle = '#b9dcf8';
      ctx.strokeStyle = '#9ac6ee';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(215, -960);
      ctx.bezierCurveTo(245, -450, 260, -150, 275, 120);
      ctx.bezierCurveTo(285, 360, 255, 640, 240, 960);
      ctx.lineTo(355, 960);
      ctx.bezierCurveTo(370, 560, 380, 260, 390, 60);
      ctx.bezierCurveTo(420, -180, 385, -520, 345, -960);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(355, -20);
      ctx.bezierCurveTo(520, -90, 720, -260, 980, -380);
      ctx.lineTo(980, 540);
      ctx.bezierCurveTo(680, 350, 480, 230, 355, 150);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const riverShift = (elapsed * 0.025) % 48;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([18, 30]);
      ctx.lineDashOffset = -riverShift;
      ctx.beginPath();
      ctx.moveTo(295, -750);
      ctx.bezierCurveTo(315, -320, 330, -40, 322, 260);
      ctx.bezierCurveTo(315, 520, 305, 720, 295, 860);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#eaf0f7';
      ctx.strokeStyle = '#9ac6ee';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(395, 200, 48, 86, 0.08, 0, TAU);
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

      // 4. 3D-shaded building footprints
      buildings.forEach((b) => {
        ctx.fillStyle = '#d2ddeb';
        ctx.fillRect(b.x + b.tall * 0.55, b.y + b.tall * 0.65, b.w, b.h);
        ctx.fillStyle = '#e5edf7';
        ctx.fillRect(b.x, b.y, b.w, b.h);
      });

      // 5. Major Phnom Penh boulevards
      majorRoads.forEach((r) => {
        ctx.strokeStyle = '#c4d2e4';
        ctx.lineWidth = r.w + 3;
        drawPath(r.pts);
        ctx.strokeStyle = r.trunk ? '#fff7d6' : '#ffffff';
        ctx.lineWidth = r.w;
        drawPath(r.pts);
      });

      [[90, -240, 22], [110, 205, 18]].forEach(([rx, ry, rad]) => {
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, TAU);
        ctx.fillStyle = '#d7ecd8';
        ctx.fill();
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#c4d2e4';
        ctx.stroke();
        ctx.lineWidth = 5.5;
        ctx.strokeStyle = '#fff7d6';
        ctx.stroke();
      });

      // 6. Pulsing rain radar & flood-risk glows
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 0.0026);
      const driftX = Math.sin(elapsed * 0.00025) * 35;
      const driftY = Math.cos(elapsed * 0.00022) * 28;
      [
        { x: -135, y: -70, r: 46, color: 'rgba(245, 158, 11,' },
        { x: -215, y: 70, r: 40, color: 'rgba(249, 115, 22,' },
        { x: 230 + driftX * 0.3, y: -155 + driftY * 0.3, r: 44, color: 'rgba(59, 130, 246,' },
        { x: -60 + driftX, y: 180 + driftY, r: 58, color: 'rgba(14, 165, 233,' },
      ].forEach((z) => {
        const g = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r + pulse * 14);
        g.addColorStop(0, `${z.color} 0.28)`);
        g.addColorStop(1, `${z.color} 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r + pulse * 14, 0, TAU);
        ctx.fill();
      });

      // 7. Animated glowing routes & moving riders
      const dashOffset = -(elapsed * 0.045);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 7.5;
      drawPath(thirdRoute);
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.55)';
      ctx.lineWidth = 4;
      drawPath(thirdRoute);

      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 8.5;
      drawPath(altRoute);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.72)';
      ctx.lineWidth = 4.5;
      drawPath(altRoute);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.lineWidth = 10.5;
      drawPath(safeRoute);
      ctx.strokeStyle = '#0063fc';
      ctx.lineWidth = 5.5;
      drawPath(safeRoute);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 24]);
      ctx.lineDashOffset = dashOffset;
      drawPath(safeRoute);
      ctx.setLineDash([]);

      [
        { pts: safeRoute, period: 16_000, offset: 0.0, color: '#0063fc' },
        { pts: safeRoute, period: 16_000, offset: 0.52, color: '#0063fc' },
        { pts: altRoute, period: 13_000, offset: 0.25, color: '#10b981' },
      ].forEach((r) => {
        const [rx, ry] = sampleRoutePt(r.pts, elapsed / r.period + r.offset);
        ctx.beginPath();
        ctx.arc(rx, ry, 12 + pulse * 5, 0, TAU);
        ctx.fillStyle = r.color === '#0063fc' ? 'rgba(0, 99, 252, 0.20)' : 'rgba(16, 185, 129, 0.20)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(rx, ry, 6, 0, TAU);
        ctx.fillStyle = r.color;
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      });

      // 8. Counter-rotated OSM landmark labels
      ctx.font = '600 11.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      landmarks.forEach((lm) => {
        ctx.save();
        ctx.translate(lm.x, lm.y);
        ctx.rotate(-cam.angle);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(lm.name, 0, 0);
        ctx.fillStyle = '#334663';
        ctx.fillText(lm.name, 0, 0);
        ctx.restore();
      });

      // 9. Counter-rotated floating flood-depth pills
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
        ctx.arc(-pillW / 2 + 12, 0, 4, 0, TAU);
        ctx.fillStyle = dot;
        ctx.fill();

        ctx.font = '700 11px Inter, system-ui, sans-serif';
        ctx.fillStyle = fg;
        ctx.textAlign = 'left';
        ctx.fillText(pin.text, -pillW / 2 + 21, 0.5);
        ctx.restore();
      });

      ctx.restore();

      // 10. Foreground animated vignette: riders helping push a motorbike through a flooded street
      if (isPortraitPhone) {
        drawPushMotoStory(elapsed, width * 0.5, Math.max(92, height * 0.165), Math.min(1, (width - 36) / 310));
      } else {
        drawPushMotoStory(elapsed, Math.min(width * 0.26, 260), Math.max(115, height * 0.18), 1.05);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const beat = STORY_BEATS[beatIdx];

  return (
    <div className="m-bg" aria-hidden="true">
      <div className="m-bg-stage">
        <canvas ref={canvasRef} className="m-bg-canvas" />
      </div>
      <div className="m-bg-tint" />
      <div className="m-story-pill" key={beatIdx}>
        <span className={`m-story-badge ${beat.badgeKind}`}>{beat.badge}</span>
        <div className="m-story-copy">
          <strong>{beat.km}</strong>
          <span>{beat.en}</span>
        </div>
      </div>
      <div className="m-orb blue" />
      <div className="m-orb teal" />
    </div>
  );
}
