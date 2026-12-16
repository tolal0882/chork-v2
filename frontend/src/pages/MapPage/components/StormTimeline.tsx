import type { CSSProperties } from 'react';
import { Icon } from '../../../components/Icon';
import { FORECAST_STEPS, STORM_COLORS } from '../../../lib/floodRisk';
import { useView } from '../ViewContext';

interface StormTimelineProps {
  hidden: boolean;
  stow: boolean;
  onSelect: (step: number) => void;
}

/** The floating "now / +15 / +30 / +45" forecast scrubber. */
export function StormTimeline({ hidden, stow, onSelect }: StormTimelineProps) {
  const { copy, step } = useView();
  return (
    <div
      className={`storm glass${stow ? ' stow' : ''}`}
      id="storm"
      role="group"
      aria-label={copy.storm}
      hidden={hidden}
      style={{ '--sc': STORM_COLORS[step] } as CSSProperties}
    >
      <span className="sic" id="stormIco" aria-hidden="true">
        <Icon name="cloud" />
      </span>
      <div className="ss" id="stormSeg">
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
