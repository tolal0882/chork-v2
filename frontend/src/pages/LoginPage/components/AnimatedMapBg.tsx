import { useEffect, useRef, useState } from 'react';

interface Waypoint {
  x: number;
  y: number;
  angle: number;
  scale: number;
}

// Persistent module-level epoch so the animation NEVER resets across screen or card switches.
const TOUR_EPOCH_MS = typeof performance !== 'undefined' ? performance.now() : 0;

/**
 * 26-second cinematic story cycle (Tablet & Laptop >= 768px only):
 *  0.00 - 0.22 (0-5.7s)  : Act 1 — Wide rotating Phnom Penh map overview
 *  0.22 - 0.30 (5.7-7.8s): Smooth zoom-in into the flooded street scene
 *  0.30 - 0.72 (7.8-18.7s): Act 2 — Large street-level scene with riders pushing moto + dialogue bubbles + Chrok dry route
 *  0.72 - 0.80 (18.7-20.8s): Smooth zoom-out back to full map
 *  0.80 - 1.00 (20.8-26s): Act 3 — Back to full rotating Phnom Penh map (seamless loop)
 */
const STORY_CYCLE_MS = 26_000;

const STORY_CAPTIONS = [
  {
    badge: 'Phnom Penh · Live Map',
    kind: 'info' as const,
    km: 'ផែនទីភ្នំពេញ — តាមដានទឹកលិច និងផ្លូវស្ងួត',
    en: 'Phnom Penh live map — scanning flooded streets.',
  },
  {
    badge: '26 cm · Flooded Street',
    kind: 'warn' as const,
    km: 'ភ្លៀងខ្លាំង ផ្លូវលិចទឹក — ជួយរុញម៉ូតូគ្នាកាត់ទឹក',
    en: 'Heavy rain floods the street — a stranger helps push a stalled moto.',
  },
  {
    badge: 'Chrok AI · Dry Route',
    kind: 'safe' as const,
    km: 'Chrok រកឃើញផ្លូវស្ងួត — ជិះដោយសុវត្ថិភាព',
    en: 'Chrok lights up the dry bypass — ride safe across the city.',
  },
];

/**
 * Custom high-DPI OSM-inspired animated Phnom Penh vector map background.
 * - Mobile (< 768px): Clean endless rotating Phnom Penh map only.
 * - Tablet & Laptop (>= 768px): Full map -> smooth zoom-in to large flooded-street
 *   motorbike-pushing story with dialogue bubbles -> smooth zoom-out back to full map.
 */
export function AnimatedMapBg() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const storyCanvasRef = useRef<HTMLCanvasElement>(null);
  const [captionIdx, setCaptionIdx] = useState(0);

  useEffect(() => {
    const sync = () => {
      const elapsed = Math.max(0, performance.now() - TOUR_EPOCH_MS);
      const p = (elapsed % STORY_CYCLE_MS) / STORY_CYCLE_MS;
      const next = p < 0.25 || p >= 0.78 ? 0 : p < 0.56 ? 1 : 2;
      setCaptionIdx((prev) => (prev === next ? prev : next));
    };
    sync();
    const timer = window.setInterval(sync, 350);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const storyCanvas = storyCanvasRef.current;
    if (!canvas || !storyCanvas) return;
    const ctx = canvas.getContext('2d');
    const sctx = storyCanvas.getContext('2d');
    if (!ctx || !sctx) return;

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
      storyCanvas.width = Math.max(1, Math.floor(width * dpr));
      storyCanvas.height = Math.max(1, Math.floor(height * dpr));
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const rand = (seed: number) => {
      const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };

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
          buildings.push({
            x: gx + 9 + rand(seed) * 34,
            y: gy + 9 + rand(seed + 1) * 30,
            w: 13 + rand(seed + 2) * 26,
            h: 11 + rand(seed + 3) * 22,
            tall: 2 + rand(seed + 4) * 5.5,
          });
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
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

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

    const drawSpeechBubble = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      kmText: string,
      enText: string,
      tailDir: 'left' | 'right',
      accent: string,
      alpha: number,
    ) => {
      if (alpha <= 0.02) return;
      c.save();
      c.globalAlpha *= alpha;
      c.translate(x, y);

      c.font = '700 12px "Kantumruy Pro", Inter, system-ui, sans-serif';
      const w1 = c.measureText(kmText).width;
      c.font = '500 10.5px Inter, system-ui, sans-serif';
      const w2 = c.measureText(enText).width;
      const bw = Math.max(w1, w2) + 24;
      const bh = 42;

      c.shadowColor = 'rgba(15, 27, 51, 0.16)';
      c.shadowBlur = 12;
      c.shadowOffsetY = 4;
      c.fillStyle = 'rgba(255, 255, 255, 0.96)';
      c.beginPath();
      c.roundRect(-bw / 2, -bh, bw, bh, 13);
      c.fill();
      c.shadowColor = 'transparent';

      c.lineWidth = 1.6;
      c.strokeStyle = accent;
      c.stroke();

      const tx = tailDir === 'left' ? -bw * 0.22 : bw * 0.22;
      c.fillStyle = 'rgba(255, 255, 255, 0.96)';
      c.beginPath();
      c.moveTo(tx - 6, -1);
      c.lineTo(tx, 9);
      c.lineTo(tx + 7, -1);
      c.closePath();
      c.fill();

      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '700 12px "Kantumruy Pro", Inter, system-ui, sans-serif';
      c.fillStyle = '#0f1b33';
      c.fillText(kmText, 0, -bh + 14.5);

      c.font = '500 10.5px Inter, system-ui, sans-serif';
      c.fillStyle = '#475569';
      c.fillText(enText, 0, -bh + 30);
      c.restore();
    };

    /**
     * Large cinematic street-level zoom scene on flat 1:1 overlay canvas (Tablet & Laptop only):
     * Positioned mathematically in the exact open viewport area for iPad portrait, iPad landscape, and laptop.
     */
    const drawZoomStoryScene = (c: CanvasRenderingContext2D, elapsed: number, zoomBlend: number, sceneT: number) => {
      if (zoomBlend <= 0.01) return;

      const isTabletPortrait = height > width;
      let cx: number;
      let cy: number;
      let maxW: number;

      if (isTabletPortrait) {
        // iPad portrait: login card sits in the lower half; scene centers cleanly in the upper showcase
        cx = width * 0.5;
        cy = Math.max(205, height * 0.245);
        maxW = Math.min(460, width - 64);
      } else if (width >= 1280) {
        // Laptop / desktop: card is 460px + 80px right padding -> open left column is [0 .. width - 540]
        const openW = Math.max(320, width - 540);
        cx = openW * 0.5;
        cy = height * 0.53;
        maxW = Math.min(500, openW - 64);
      } else {
        // iPad landscape (768..1279px wide): card is 440px + 56px right padding -> open left column is [0 .. width - 496]
        const openW = Math.max(280, width - 496);
        cx = openW * 0.5;
        cy = height * 0.54;
        maxW = Math.min(430, openW - 40);
      }

      const scale = (maxW / 420) * lerp(0.58, 1.0, easeOutCubic(zoomBlend));

      const inPush = sceneT < 0.56;
      const inScan = sceneT >= 0.56 && sceneT < 0.74;
      const inCruise = sceneT >= 0.74;

      const travel = inPush
        ? lerp(-95, -10, sceneT / 0.56)
        : inScan
          ? lerp(-10, 14, (sceneT - 0.56) / 0.18)
          : lerp(14, 155, easeInOutSine((sceneT - 0.74) / 0.26));

      const floodAlpha = inPush ? 1 : inScan ? 1 - (sceneT - 0.56) / 0.18 : 0;
      const stride = Math.sin(elapsed * 0.0105);
      const bob = inPush ? Math.abs(stride) * 2.6 : inCruise ? Math.sin(elapsed * 0.025) * 1.2 : 0.7;
      const wheelRot = elapsed * (inCruise ? 0.024 : 0.0045);

      c.save();
      c.globalAlpha = clamp01(zoomBlend * 1.15);
      c.translate(cx, cy);
      c.scale(scale, scale);

      c.shadowColor = 'rgba(15, 27, 51, 0.20)';
      c.shadowBlur = 32;
      c.shadowOffsetY = 12;
      c.fillStyle = 'rgba(244, 248, 253, 0.92)';
      c.beginPath();
      c.roundRect(-210, -118, 420, 236, 30);
      c.fill();
      c.shadowColor = 'transparent';
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      c.stroke();

      c.save();
      c.beginPath();
      c.roundRect(-210, -118, 420, 236, 30);
      c.clip();

      const sky = c.createLinearGradient(0, -118, 0, 50);
      sky.addColorStop(0, inCruise ? '#dbeafe' : '#cbd5e1');
      sky.addColorStop(1, '#eef4fb');
      c.fillStyle = sky;
      c.fillRect(-210, -118, 420, 175);

      c.fillStyle = 'rgba(186, 203, 224, 0.55)';
      [
        [-195, -24, 52, 74], [-138, -38, 60, 88], [-72, -16, 48, 66],
        [18, -32, 64, 82], [90, -22, 54, 72], [152, -36, 56, 86],
      ].forEach(([bx, by, bw, bh]) => c.fillRect(bx, by, bw, bh));

      c.fillStyle = 'rgba(134, 214, 160, 0.55)';
      [[-10, 14, 22], [148, 18, 20], [-162, 20, 18]].forEach(([tx, ty, tr]) => {
        c.beginPath();
        c.arc(tx, ty, tr, 0, TAU);
        c.fill();
      });

      c.fillStyle = inCruise ? '#dbeafe' : '#cbd5e1';
      c.fillRect(-210, 44, 420, 76);
      c.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      c.lineWidth = 2.6;
      c.setLineDash([16, 16]);
      c.lineDashOffset = inCruise ? -(elapsed * 0.11) : -(elapsed * 0.02);
      c.beginPath();
      c.moveTo(-210, 74);
      c.lineTo(210, 74);
      c.stroke();
      c.setLineDash([]);

      if (floodAlpha > 0.02) {
        c.fillStyle = `rgba(37, 138, 232, ${0.34 * floodAlpha})`;
        c.fillRect(-210, 48, 420, 72);

        c.strokeStyle = `rgba(255, 255, 255, ${0.65 * floodAlpha})`;
        c.lineWidth = 2;
        c.beginPath();
        for (let wx = -210; wx <= 210; wx += 10) {
          const wy = 52 + Math.sin(wx * 0.065 + elapsed * 0.007) * 2.6;
          if (wx === -210) c.moveTo(wx, wy);
          else c.lineTo(wx, wy);
        }
        c.stroke();

        c.strokeStyle = `rgba(37, 99, 235, ${0.28 * floodAlpha})`;
        c.lineWidth = 1.6;
        for (let i = 0; i < 24; i++) {
          const rx = ((i * 29 + elapsed * 0.07) % 440) - 220;
          const ry = ((i * 37 + elapsed * 0.18) % 236) - 118;
          c.beginPath();
          c.moveTo(rx, ry);
          c.lineTo(rx - 7, ry + 16);
          c.stroke();
        }
      }

      if (inScan) {
        const sp = (sceneT - 0.56) / 0.18;
        const rad = 22 + sp * 175;
        c.strokeStyle = `rgba(0, 99, 252, ${0.62 * (1 - sp)})`;
        c.lineWidth = 4;
        c.beginPath();
        c.arc(travel + 16, 36, rad, 0, TAU);
        c.stroke();
      }

      if (inCruise) {
        c.strokeStyle = '#0063fc';
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(-210, 72);
        c.lineTo(210, 72);
        c.stroke();
      }

      // Helper person pushing from behind
      const helperX = inCruise ? -18 : travel - 48;
      const helperY = 44 - (inPush ? Math.abs(stride) * 2.4 : 0);
      c.save();
      c.translate(helperX, helperY);
      c.scale(1.38, 1.38);

      c.strokeStyle = '#1e3a5f';
      c.lineWidth = 4.2;
      c.lineCap = 'round';
      const legSwing = inPush ? stride * 7.5 : 0;
      c.beginPath();
      c.moveTo(-2, 4);
      c.lineTo(-4 - legSwing, 16);
      c.moveTo(2, 4);
      c.lineTo(5 + legSwing, 16);
      c.stroke();

      const lean = inPush ? 0.34 : inScan ? 0.14 : -0.04;
      c.save();
      c.rotate(lean);
      c.fillStyle = '#0d9488';
      c.beginPath();
      c.roundRect(-7, -14, 13, 19, 6);
      c.fill();

      c.strokeStyle = '#14b8a6';
      c.lineWidth = 3.8;
      c.beginPath();
      if (inCruise) {
        const wave = Math.sin(elapsed * 0.018) * 5;
        c.moveTo(3, -10);
        c.lineTo(10, -23 + wave);
      } else {
        c.moveTo(4, -9);
        c.lineTo(23, -5);
      }
      c.stroke();

      c.fillStyle = '#f5cfa0';
      c.beginPath();
      c.arc(1, -20, 5.5, 0, TAU);
      c.fill();
      c.fillStyle = '#0f766e';
      c.beginPath();
      c.arc(1, -21.5, 5.8, Math.PI, TAU);
      c.fill();
      c.restore();
      c.restore();

      // Motorbike + Rider #1
      c.save();
      c.translate(travel + 12, 44 - bob);
      c.scale(1.38, 1.38);

      if (inCruise) {
        c.strokeStyle = 'rgba(0, 99, 252, 0.48)';
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(-36, -6);
        c.lineTo(-60, -6);
        c.moveTo(-32, 2);
        c.lineTo(-52, 2);
        c.stroke();
      }

      [-15, 16].forEach((wx) => {
        c.save();
        c.translate(wx, 10);
        c.fillStyle = '#1e293b';
        c.beginPath();
        c.arc(0, 0, 8.5, 0, TAU);
        c.fill();
        c.fillStyle = '#cbd5e1';
        c.beginPath();
        c.arc(0, 0, 4.2, 0, TAU);
        c.fill();
        c.strokeStyle = '#64748b';
        c.lineWidth = 1.2;
        c.rotate(wheelRot);
        c.beginPath();
        c.moveTo(-4, 0);
        c.lineTo(4, 0);
        c.moveTo(0, -4);
        c.lineTo(0, 4);
        c.stroke();
        c.restore();
      });

      c.fillStyle = '#0063fc';
      c.beginPath();
      c.moveTo(-22, 1);
      c.lineTo(-4, 1);
      c.lineTo(5, 7);
      c.lineTo(13, -7);
      c.lineTo(20, -6);
      c.lineTo(18, 8);
      c.lineTo(-18, 9);
      c.closePath();
      c.fill();

      c.fillStyle = '#0f172a';
      c.beginPath();
      c.roundRect(-19, -4, 18, 5, 2.5);
      c.fill();
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-20, -2);
      c.lineTo(-24, -2);
      c.stroke();

      c.strokeStyle = '#0f172a';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(13, -7);
      c.lineTo(10, -14);
      c.stroke();
      c.fillStyle = 'rgba(253, 224, 71, 0.58)';
      c.beginPath();
      c.moveTo(20, -6);
      c.lineTo(44, -14);
      c.lineTo(44, 3);
      c.closePath();
      c.fill();

      c.fillStyle = '#f59e0b';
      c.beginPath();
      c.roundRect(-10, -20, 12, 17, 5);
      c.fill();
      c.strokeStyle = '#fbbf24';
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(0, -15);
      c.lineTo(10, -13);
      c.stroke();
      c.strokeStyle = '#1e293b';
      c.lineWidth = 3.8;
      c.beginPath();
      c.moveTo(-4, -3);
      c.lineTo(4, 3);
      c.lineTo(3, 9);
      c.stroke();
      c.fillStyle = '#f5cfa0';
      c.beginPath();
      c.arc(-3, -25, 5.2, 0, TAU);
      c.fill();
      c.fillStyle = '#0063fc';
      c.beginPath();
      c.arc(-3, -26.2, 5.8, Math.PI * 0.9, TAU * 1.05);
      c.fill();
      c.restore();

      if (floodAlpha > 0.08) {
        c.fillStyle = `rgba(255, 255, 255, ${0.9 * floodAlpha})`;
        for (let s = 0; s < 8; s++) {
          const sp = (elapsed * 0.005 + s * 0.17) % 1;
          const sx = travel - 36 + s * 13 + Math.cos(s * 2.1) * sp * 12;
          const sy = 56 - Math.sin(sp * Math.PI) * 14;
          c.beginPath();
          c.arc(sx, sy, 2.2 * (1 - sp * 0.5), 0, TAU);
          c.fill();
        }
      }

      if (sceneT >= 0.04 && sceneT < 0.30) {
        const a = clamp01(Math.min((sceneT - 0.04) / 0.06, (0.30 - sceneT) / 0.06));
        drawSpeechBubble(
          c,
          Math.max(-90, Math.min(95, travel + 22)),
          -28,
          '«អូយ! ម៉ូតូរលត់ហើយ ទឹកលិចជ្រៅណាស់!»',
          '“Oh no, stalled in 26 cm floodwater!”',
          'left',
          '#f59e0b',
          a,
        );
      } else if (sceneT >= 0.30 && sceneT < 0.58) {
        const a = clamp01(Math.min((sceneT - 0.30) / 0.06, (0.58 - sceneT) / 0.06));
        drawSpeechBubble(
          c,
          Math.max(-95, Math.min(85, helperX + 10)),
          -28,
          '«ចាំខ្ញុំជួយរុញ! លើកក្រោយមើល Chrok សិន!»',
          '“I’ll help push! Check Chrok next time!”',
          'left',
          '#0d9488',
          a,
        );
      } else if (sceneT >= 0.58 && sceneT < 0.96) {
        const a = clamp01(Math.min((sceneT - 0.58) / 0.06, (0.96 - sceneT) / 0.06));
        drawSpeechBubble(
          c,
          0,
          -34,
          '«អរគុណច្រើន! Chrok រកឃើញផ្លូវស្ងួតហើយ!»',
          '“Thanks! Chrok found a dry bypass — ride safe!”',
          'right',
          '#0063fc',
          a,
        );
      }

      c.restore();
      c.restore();
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, now - TOUR_EPOCH_MS);
      const cam = sampleCamera(elapsed);
      const isTabletOrLaptop = width >= 768 && height >= 600;
      const isPortraitPhone = height > width && width < 768;

      // Compute zoom-in / zoom-out envelope for tablet & laptop story
      const cycleP = (elapsed % STORY_CYCLE_MS) / STORY_CYCLE_MS;
      let zoomBlend = 0;
      let sceneT = 0;
      if (isTabletOrLaptop) {
        if (cycleP >= 0.22 && cycleP < 0.30) {
          zoomBlend = easeInOutSine((cycleP - 0.22) / 0.08);
          sceneT = 0;
        } else if (cycleP >= 0.30 && cycleP < 0.72) {
          zoomBlend = 1;
          sceneT = (cycleP - 0.30) / 0.42;
        } else if (cycleP >= 0.72 && cycleP < 0.80) {
          zoomBlend = 1 - easeInOutSine((cycleP - 0.72) / 0.08);
          sceneT = 1;
        }
      }

      // Gently zoom the background map in as the story scene zooms in, then pull back out!
      const storyMapZoom = 1 + zoomBlend * 0.45;
      const baseScale = isPortraitPhone ? Math.max(width, height) / 1280 : Math.max(width, height) / 1060;
      const scale = baseScale * cam.scale * storyMapZoom;

      ctx.fillStyle = '#eef3f9';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(width * 0.5, isPortraitPhone ? height * 0.23 : height * 0.44);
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

      // 10. Flat 1:1 overlay canvas for Tablet & Laptop zoom-in story scene
      sctx.clearRect(0, 0, width, height);
      if (isTabletOrLaptop && zoomBlend > 0.01) {
        drawZoomStoryScene(sctx, elapsed, zoomBlend, sceneT);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const caption = STORY_CAPTIONS[captionIdx];

  return (
    <div className="m-bg" aria-hidden="true">
      <div className="m-bg-stage">
        <canvas ref={canvasRef} className="m-bg-canvas" />
      </div>
      <div className="m-bg-tint" />
      <canvas ref={storyCanvasRef} className="m-story-canvas" />
      <div className="m-story-pill" key={captionIdx}>
        <span className={`m-story-badge ${caption.kind}`}>{caption.badge}</span>
        <div className="m-story-copy">
          <strong>{caption.km}</strong>
          <span>{caption.en}</span>
        </div>
      </div>
      <div className="m-orb blue" />
      <div className="m-orb teal" />
    </div>
  );
}
