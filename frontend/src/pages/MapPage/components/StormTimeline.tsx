import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { Icon } from '../../../components/Icon';
import { FORECAST_STEPS, STORM_COLORS } from '../../../lib/floodRisk';
import { useView } from '../ViewContext';

interface StormTimelineProps {
  hidden: boolean;
  stow: boolean;
  onSelect: (step: number) => void;
}

/** The floating "Now / +15m / +30m / +45m / +60m" forecast scrubber with smooth swipe support. */
export function StormTimeline({ hidden, stow, onSelect }: StormTimelineProps) {
  const { copy, step } = useView();
  const segRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const pickFromClientX = (clientX: number) => {
    const el = segRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(0.999, (clientX - rect.left) / Math.max(1, rect.width)));
    const next = Math.floor(ratio * FORECAST_STEPS.length);
    if (next !== step) onSelect(next);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pickFromClientX(e.clientX);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    pickFromClientX(e.clientX);
  };

  const onPointerUp = () => {
    dragging.current = false;
  };

  return (
    <div
      className={`storm glass${stow ? ' stow' : ''}`}
      id="storm"
      role="group"
      aria-label={copy.storm}
      hidden={hidden}
      style={{ '--sc': STORM_COLORS[step] ?? STORM_COLORS[0] } as CSSProperties}
    >
      <span className="sic" id="stormIco" aria-hidden="true">
        <Icon name="cloud" />
      </span>
      <div
        className="ss"
        id="stormSeg"
        ref={segRef}
        style={{ touchAction: 'none', position: 'relative' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <span
          className="ss-thumb"
          aria-hidden="true"
          style={{
            width: `${100 / FORECAST_STEPS.length}%`,
            transform: `translateX(${step * 100}%)`,
          }}
        />
        {FORECAST_STEPS.map((i) => (
          <button
            key={i}
            aria-pressed={i === step}
            aria-label={i ? `+${i * 15} ${copy.min}` : copy.now}
            onClick={() => onSelect(i)}
          >
            {i ? `+${i * 15}m` : copy.now}
          </button>
        ))}
      </div>
    </div>
  );
}
