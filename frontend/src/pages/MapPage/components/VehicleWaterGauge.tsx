import { memo } from 'react';
import { Icon } from '../../../components/Icon';
import { MODE_KEYS, VEHICLE_SPECS, type VehicleKey } from '../waterline';
import { useView } from '../ViewContext';

interface VehicleWaterGaugeProps {
  depthCm: number;
  mode?: number;
  onSelectMode?: (mode: number) => void;
}

/** Side-view vehicle paths aligned flush to the y=92 road baseline (Hugeicons MIT + MDI Apache 2.0). */
const GAUGE_PATHS: Record<Exclude<VehicleKey, 'moto'>, { d: string; transform: string }> = {
  car: {
    d: 'm16 6l3 4h2c1.11 0 2 .89 2 2v3h-2a3 3 0 0 1-3 3a3 3 0 0 1-3-3H9a3 3 0 0 1-3 3a3 3 0 0 1-3-3H1v-3c0-1.11.89-2 2-2l3-4zm-5.5 1.5H6.75L4.86 10h5.64zm1.5 0V10h5.14l-1.89-2.5zm-6 6A1.5 1.5 0 0 0 4.5 15A1.5 1.5 0 0 0 6 16.5A1.5 1.5 0 0 0 7.5 15A1.5 1.5 0 0 0 6 13.5m12 0a1.5 1.5 0 0 0-1.5 1.5a1.5 1.5 0 0 0 1.5 1.5a1.5 1.5 0 0 0 1.5-1.5a1.5 1.5 0 0 0-1.5-1.5',
    transform: 'translate(25.2 -5.2) scale(5.4)',
  },
  tuk: {
    d: 'M20 14.05v-1.32c0-.47-.16-.93-.46-1.29L15.6 6.72c-.38-.46-.94-.72-1.54-.72H4c-1.1 0-2 .9-2 2v7c0 1.1.9 2 2 2h.05a2.5 2.5 0 0 0 4.9 0h8.1A2.5 2.5 0 1 0 20 14.05M3.5 8c0-.27.23-.5.5-.5h3V12H3.5zm3 9.5c-.55 0-1-.45-1-1s.45-1 1-1s1 .45 1 1s-.45 1-1 1m6.5-2H9V14h2v-2H9V7.5h4zm2-7.16L18.05 12H15zm4.5 9.16c-.55 0-1-.45-1-1s.45-1 1-1s1 .45 1 1s-.45 1-1 1',
    transform: 'translate(27.9 -10.6) scale(5.4)',
  },
  walk: {
    d: 'M14.12 10H19V8.2h-3.62l-2-3.33c-.3-.5-.84-.84-1.46-.84c-.18 0-.34.03-.5.08L6 5.8V11h1.8V7.33l2.11-.66L6 22h1.8l2.87-8.11L13 17v5h1.8v-6.41l-2.49-4.54l.73-2.87M14 3.8c1 0 1.8-.8 1.8-1.8S15 .2 14 .2S12.2 1 12.2 2S13 3.8 14 3.8',
    transform: 'translate(43.8 10.6) scale(3.7)',
  },
};

function VehicleSilhouette({ vehicle }: { vehicle: VehicleKey }) {
  if (vehicle === 'moto') {
    return (
      <g
        className="vg-vehicle"
        transform="translate(27.6 -6.8) scale(5.2)"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M2 16c0-3.182 2.239-5 5-5s5 1.818 5 5z" fill="currentColor" fillOpacity="0.1" />
        <path d="M5 8h4" />
        <path d="M10 16a3 3 0 1 1-6 0" />
        <circle cx="20" cy="17" r="2" />
        <path d="M16 8c1.333.638 4 3.174 4 7M15.99 5h.547c.984 0 1.888.58 2.344 1.503c.315.64 0 1.497-.896 1.497H15.99m0-3v3m0-3h-3.046m3.046 3c0 1.913-.212 8-3.99 8h5.666" />
      </g>
    );
  }
  const { d, transform } = GAUGE_PATHS[vehicle];
  return (
    <g className="vg-vehicle" transform={transform} fill="currentColor" stroke="none">
      <path d={d} />
    </g>
  );
}

/**
 * Side-view vehicle waterline gauge showing how predicted flood depth hits
 * your moto, tuk-tuk, car, or walking stride (hub -> exhaust -> seat).
 */
export const VehicleWaterGauge = memo(function VehicleWaterGauge({ depthCm, mode, onSelectMode }: VehicleWaterGaugeProps) {
  const view = useView();
  const { copy } = view;
  const activeMode = mode ?? view.mode ?? 0;
  const vehicle = MODE_KEYS[activeMode] ?? 'moto';
  const spec = VEHICLE_SPECS[vehicle];
  const marks = copy.gaugeMarks[vehicle];
  const clamped = Math.max(0, Math.min(spec.maxCm, depthCm));

  // Road baseline is at y=92, top of gauge is y=12 (80px tall scale)
  const baseY = 92;
  const scaleH = 80;
  const yFor = (cm: number) => baseY - (cm / spec.maxCm) * scaleH;
  const waterH = Math.max(0, baseY - yFor(clamped));

  /* The stage is 120px tall and the silhouettes were drawn on a 240x100 box with the road at y=92. */
  const STAGE_SCALE = 1.2;
  const yPx = (cm: number) => yFor(Math.max(0, Math.min(spec.maxCm, cm))) * STAGE_SCALE;
  const roadPx = baseY * STAGE_SCALE;

  return (
    <div className="vg">
      <div className="vg-stage" role="img" aria-label={`${copy.modes[activeMode]}, ${depthCm} cm`}>
        <svg viewBox="0 0 240 100" className="vg-svg" aria-hidden="true">
          <VehicleSilhouette vehicle={vehicle} />
        </svg>
        {waterH > 0 && <div className="vg-water" style={{ top: yPx(clamped), height: roadPx - yPx(clamped) }} />}
        {spec.marks.map((cm, idx) => (
          <div key={cm} className={`vg-mark${depthCm >= cm ? ' hit' : ''}`} style={{ top: yPx(cm) }}>
            <i />
            <span>
              {marks[idx]} {cm} cm
            </span>
          </div>
        ))}
        <div className="vg-road" style={{ top: roadPx }} />
      </div>

      {onSelectMode && (
        <div className="chips sheet-chips has-sel vg-modes" role="group" aria-label={copy.vehicle}>
          {copy.modes.map((label, idx) => (
            <button
              key={label}
              type="button"
              className="chip chip-labeled"
              aria-pressed={activeMode === idx}
              onClick={() => onSelectMode(idx)}
            >
              <Icon name={MODE_KEYS[idx]} />
              <span className="chip-lbl">{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
