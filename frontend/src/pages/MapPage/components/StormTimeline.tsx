import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Icon } from '../../../components/Icon';
import { FORECAST_STEPS, STORM_COLORS } from '../../../lib/floodRisk';
import type { View } from '../../../types';
import { useView } from '../ViewContext';

interface StormTimelineProps {
  hidden: boolean;
  stow: boolean;
  view: View;
  onSelect: (step: number) => void;
}

/** The floating "Now / +15m / +30m / +45m / +60m" forecast scrubber with smooth swipe & compact animation. */
export function StormTimeline({ hidden, stow, view, onSelect }: StormTimelineProps) {
  const { copy, step } = useView();
  const segRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [compact, setCompact] = useState(false);

  /* Expanded by default on explore; auto-compact when inspecting a place (which has its own slider). */
  useEffect(() => {
    if (view === 'place') setCompact(true);
    else if (view === 'explore') setCompact(false);
  }, [view]);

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
      className={`storm glass${stow ? ' stow' : ''}${compact ? ' compact' : ''}`}
      id="storm"
      role="group"
      aria-label={copy.storm}
      hidden={hidden}
      style={{ '--sc': STORM_COLORS[step] ?? STORM_COLORS[0] } as CSSProperties}
    >
      <button
        type="button"
        className="sic"
        id="stormIco"
        aria-expanded={!compact}
        aria-label={compact ? 'Expand forecast timeline' : 'Compact forecast timeline'}
        title={compact ? 'Expand forecast timeline' : 'Compact forecast timeline'}
        onClick={() => setCompact((v) => !v)}
      >
        <Icon name="cloud" />
      </button>
      <div className="storm-track">
        <button
          type="button"
          className="storm-compact-lbl"
          tabIndex={compact ? 0 : -1}
          aria-hidden={!compact}
          onClick={() => setCompact(false)}
        >
          {step ? `+${step * 15}m` : copy.rainSoon}
        </button>
        <div
          className="ss"
          id="stormSeg"
          ref={segRef}
          aria-hidden={compact}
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
              tabIndex={compact ? -1 : 0}
              aria-pressed={i === step}
              aria-label={i ? `+${i * 15} ${copy.min}` : copy.now}
              onClick={() => onSelect(i)}
            >
              {i ? `+${i * 15}m` : copy.now}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
