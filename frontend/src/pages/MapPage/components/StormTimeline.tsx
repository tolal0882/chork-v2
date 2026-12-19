import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Icon } from '../../../components/Icon';
import { FORECAST_STEPS, levelOf } from '../../../lib/floodRisk';
import { UI_LEVEL_COLOR } from '../uiLevel';
import { spots } from '../../../services/floodData';
import type { View } from '../../../types';
import { useView } from '../ViewContext';

interface StormTimelineProps {
  hidden: boolean;
  stow: boolean;
  view: View;
  onSelect: (step: number) => void;
}

/**
 * Floating flood forecast for the map (Now -> +60m): a pill that says what happens next,
 * opening to a straight slider over the deepest predicted street flood in Phnom Penh.
 */
export const StormTimeline = memo(function StormTimeline({ hidden, stow, view, onSelect }: StormTimelineProps) {
  const { copy, step, floodRev, clock } = useView();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [compact, setCompact] = useState(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  useEffect(() => {
    if (view === 'place') setCompact(true);
  }, [view]);

  const ratio = dragRatio ?? step / (FORECAST_STEPS.length - 1);

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const r = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setDragRatio(r);
    const next = Math.round(r * (FORECAST_STEPS.length - 1));
    if (next !== step) onSelect(next);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    updateFromClientX(e.clientX);
  };

  const onPointerUp = () => {
    dragging.current = false;
    setDragRatio(null);
  };

  // Peak predicted flood depth across Phnom Penh at each 15-minute step
  const stepDepths = useMemo(
    () => FORECAST_STEPS.map((s) => spots.reduce((mx, sp) => Math.max(mx, sp.d[s] ?? 0), 0)),
    [floodRev],
  );

  const currentDepth = stepDepths[step] ?? 0;
  const level = levelOf(currentDepth);
  const timeLabel = step === 0 ? copy.now : clock(step * 15);
  const floodLabel = `${currentDepth} cm, ${level === 'safe' ? copy.plovChrok : copy[level]}`;

  /* The pill says what happens from now: water already here, the first step that reaches 10 cm, or a dry hour. */
  const nowDepth = stepDepths[0] ?? 0;
  const firstWetStep = stepDepths.findIndex((depth) => depth >= 10);
  const pillLabel =
    nowDepth >= 10 ? copy.fcWaterNow(nowDepth) : firstWetStep > 0 ? copy.fcDrySoon(clock(firstWetStep * 15)) : copy.fcDryHour;
  const pillLevel = levelOf(nowDepth >= 10 ? nowDepth : 0);


  return (
    <div
      className={`storm glass${stow ? ' stow' : ''}${compact ? ' compact' : ''}`}
      id="storm"
      role="group"
      aria-label={copy.storm}
      hidden={hidden}
      style={{ '--sc': compact ? (pillLevel === 'safe' ? 'var(--ui-accent)' : UI_LEVEL_COLOR[pillLevel]) : UI_LEVEL_COLOR[level] } as CSSProperties}
    >
      <button
        type="button"
        className="sic"
        id="stormIco"
        aria-expanded={!compact}
        aria-label={compact ? copy.fcOpen : copy.fcClose}
        title={compact ? copy.fcOpen : copy.fcClose}
        onClick={() => setCompact((v) => !v)}
      >
        <Icon name="drop" />
      </button>

      <div className="storm-track">
        <button
          type="button"
          className="storm-compact-lbl"
          tabIndex={compact ? 0 : -1}
          aria-hidden={!compact}
          onClick={() => setCompact(false)}
        >
          {pillLabel}
        </button>

        <div className="rain-tl" aria-hidden={compact}>
          <div className="rain-tl-meta">
            <span className="rain-tl-now">{timeLabel}</span>
            <span className="rain-tl-lvl">{floodLabel}</span>
          </div>
          <div
            className="rain-tl-scrub"
            id="stormSeg"
            ref={trackRef}
            role="slider"
            tabIndex={compact ? -1 : 0}
            aria-label={copy.storm}
            aria-valuemin={0}
            aria-valuemax={60}
            aria-valuenow={step * 15}
            aria-valuetext={`${timeLabel}, ${floodLabel}`}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                onSelect(Math.min(FORECAST_STEPS.length - 1, step + 1));
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                onSelect(Math.max(0, step - 1));
              }
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <i className="rain-tl-rail" aria-hidden="true">
              <i className="rain-tl-fill" style={{ width: `${ratio * 100}%` }} />
            </i>
            <span className="rain-tl-thumb" style={{ left: `${ratio * 100}%` }} />
          </div>
          <div className="rain-tl-ticks" aria-hidden="true">
            {FORECAST_STEPS.map((i) => (
              <span
                key={i}
                className={i === step ? 'on' : ''}
                style={{
                  left: `${(i / (FORECAST_STEPS.length - 1)) * 100}%`,
                  transform: 'translateX(-50%)',
                }}
              >
                {i ? clock(i * 15, true) : copy.now}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});
