import { FORECAST_STEPS } from '../../../lib/floodRisk';
import { useView } from '../ViewContext';

/** "Leave: Now +15 +30 +45" selector used inside the panel. */
export function ForecastSegment({ onSelect }: { onSelect: (step: number) => void }) {
  const { copy, step } = useView();
  return (
    <div className="seg" role="group" aria-label={copy.leave}>
      <span className="lab">{copy.leave}</span>
      {FORECAST_STEPS.map((i) => (
        <button key={i} aria-pressed={i === step} onClick={() => onSelect(i)}>
          {i ? `+${i * 15}` : copy.now}
        </button>
      ))}
    </div>
  );
}
