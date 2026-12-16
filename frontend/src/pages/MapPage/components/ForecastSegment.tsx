import { useRef, type PointerEvent } from 'react';
import { FORECAST_STEPS } from '../../../lib/floodRisk';
import { useView } from '../ViewContext';

/** "Leave: Now +15 +30 +45 +60" selector with smooth swipe support. */
export function ForecastSegment({ onSelect }: { onSelect: (step: number) => void }) {
  const { copy, step } = useView();
  const groupRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const pickFromClientX = (clientX: number) => {
    const el = groupRef.current;
    if (!el) return;
    const btns = Array.from(el.querySelectorAll('button'));
    if (!btns.length) return;
    const first = btns[0].getBoundingClientRect().left;
    const last = btns[btns.length - 1].getBoundingClientRect().right;
    const ratio = Math.max(0, Math.min(0.999, (clientX - first) / Math.max(1, last - first)));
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
      className="seg"
      ref={groupRef}
      role="group"
      aria-label={copy.leave}
      style={{ touchAction: 'none' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <span className="lab">{copy.leave}</span>
      {FORECAST_STEPS.map((i) => (
        <button key={i} aria-pressed={i === step} onClick={() => onSelect(i)}>
          {i ? `+${i * 15}` : copy.now}
        </button>
      ))}
    </div>
  );
}
