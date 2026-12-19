import { memo, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { FORECAST_STEPS, levelOf } from '../../../lib/floodRisk';
import { spots } from '../../../services/floodData';
import { UI_LEVEL_COLOR } from '../uiLevel';
import { useView } from '../ViewContext';

interface ForecastSegmentProps {
  /** Optional 5-step flood depth series (cm) for the active spot or route. */
  depths?: number[];
  onSelect: (step: number) => void;
}

const LAST = FORECAST_STEPS.length - 1;

/** Left/right edge labels align to the slider ends; the middle ones centre on their step. */
const alignAt = (index: number): CSSProperties => ({
  left: `${(index / LAST) * 100}%`,
  transform: index === 0 ? 'none' : index === LAST ? 'translateX(-100%)' : 'translateX(-50%)',
});

/** Inline flood forecast for the Place and Directions panels: a straight slider over the next hour, depth above each step. */
export const ForecastSegment = memo(function ForecastSegment({ depths, onSelect }: ForecastSegmentProps) {
  const { copy, step, floodRev, clock } = useView();
  const railRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  const ratio = dragRatio ?? step / LAST;

  const updateFromClientX = (clientX: number) => {
    const el = railRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const r = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setDragRatio(r);
    const next = Math.round(r * LAST);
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

  const stepDepths = useMemo(
    () =>
      depths && depths.length === FORECAST_STEPS.length
        ? depths
        : FORECAST_STEPS.map((s) => spots.reduce((mx, sp) => Math.max(mx, sp.d[s] ?? 0), 0)),
    [depths, floodRev],
  );

  const currentDepth = stepDepths[step] ?? 0;
  const timeOf = (i: number) => (i === 0 ? copy.now : clock(i * 15, true));

  return (
    <div className="fc">
      <div className="fc-row fc-vals" aria-hidden="true">
        {stepDepths.map((depth, i) => (
          <span
            key={i}
            className={`fc-val${i === step ? ' on' : ''}`}
            style={{ ...alignAt(i), color: i === step ? UI_LEVEL_COLOR[levelOf(depth)] : undefined }}
          >
            {i === step ? `${depth} cm` : depth}
          </span>
        ))}
      </div>
      <div
        className="fc-chart"
        role="slider"
        tabIndex={0}
        aria-label={copy.storm}
        aria-valuemin={0}
        aria-valuemax={60}
        aria-valuenow={step * 15}
        aria-valuetext={`${timeOf(step)}, ${currentDepth} cm`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            onSelect(Math.min(LAST, step + 1));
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
        <div className="fc-row fc-rail" ref={railRef}>
          <i className="fc-fill" style={{ width: `${ratio * 100}%` }} />
          {FORECAST_STEPS.map((i) => (
            <i key={i} className={`fc-stop${i / LAST <= ratio ? ' past' : ''}`} style={{ left: `${(i / LAST) * 100}%` }} />
          ))}
          <span className="fc-dot" style={{ left: `${ratio * 100}%` }} aria-hidden="true" />
        </div>
      </div>
      <div className="fc-row fc-ticks">
        {FORECAST_STEPS.map((i) => (
          <button key={i} type="button" className={i === step ? 'on' : ''} style={alignAt(i)} onClick={() => onSelect(i)}>
            {timeOf(i)}
          </button>
        ))}
      </div>
    </div>
  );
});
