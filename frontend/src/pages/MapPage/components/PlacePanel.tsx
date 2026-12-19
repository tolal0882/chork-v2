import { memo, useMemo } from 'react';
import { Icon } from '../../../components/Icon';
import { levelOf } from '../../../lib/floodRisk';
import { distanceMeters } from '../../../lib/geometry';
import { spots } from '../../../services/floodData';
import type { FloodSpot, Place, PlaceRecord, Ref, Shelter } from '../../../types';
import { UI_LEVEL_COLOR } from '../uiLevel';
import { waterlineSentence } from '../waterline';
import { useView } from '../ViewContext';
import { ForecastSegment } from './ForecastSegment';
import { VehicleWaterGauge } from './VehicleWaterGauge';

interface PlacePanelProps {
  target: Ref;
  saved: Record<string, boolean>;
  alertsOn: Record<number, boolean>;
  starting?: boolean;
  onDirections: () => void;
  onStart: () => void;
  onSave: () => void;
  onAlert: () => void;
  onShare: () => void;
  onSelectStep: (step: number) => void;
  onSelectMode: (mode: number) => void;
}

function nearestSpot(record: PlaceRecord): FloodSpot | null {
  if (!spots.length) return null;
  let best = spots[0];
  let bestDistance = Infinity;
  spots.forEach((spot) => {
    const distance = distanceMeters(spot.p, record.p);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = spot;
    }
  });
  return best;
}

/** Place detail: title, actions, water depth with the vehicle gauge, and the 5-step depth forecast. */
export const PlacePanel = memo(function PlacePanel({ target, saved, alertsOn, starting, onDirections, onStart, onSave, onAlert, onShare, onSelectStep, onSelectMode }: PlacePanelProps) {
  const view = useView();
  const { copy, step } = view;
  const record = view.resolve(target);
  const kind = target.kind;
  const spot = useMemo(() => (kind === 's' ? (record as FloodSpot) : nearestSpot(record)), [kind, record]);
  const currentDepth = spot ? (spot.d[step] ?? 0) : 0;
  const level = levelOf(currentDepth);
  const subtitle =
    kind === 'h' ? `${copy.type[(record as Shelter).ty]}, ${copy.open}` : kind === 's' ? copy.type.s : (record as Place).sub || copy.type.p;
  const isSaved = Boolean(saved[kind + target.i]);
  const alertOn = Boolean(alertsOn[target.i]);

  return (
    <>
      <div>
        <h1 className="h1">{view.nameOf(record)}</h1>
        <div className="sub">
          {subtitle}, {view.distance(record)} {copy.away}
        </div>
      </div>
      <div className="acts">
        {kind !== 's' ? (
          <>
            <button className="act pri" id="pDir" onClick={onDirections}>
              {copy.dir}
            </button>
            <button className={`act${starting ? ' is-loading' : ''}`} id="pStart" disabled={starting} onClick={onStart}>
              {starting ? <span className="btn-spin dark" aria-hidden="true" /> : null}
              {starting ? copy.calculating : copy.start}
            </button>
          </>
        ) : (
          <button className="act pri" id="pAlert" aria-pressed={alertOn} onClick={onAlert}>
            <Icon name="bell" style={alertOn ? { fill: 'currentColor' } : undefined} />
            {alertOn ? copy.alertOn : copy.alertMe}
          </button>
        )}
        <button
          className={`act act-ico${isSaved ? ' on' : ''}`}
          id="pSave"
          aria-label={isSaved ? copy.saved : copy.save}
          aria-pressed={isSaved}
          title={isSaved ? copy.saved : copy.save}
          onClick={onSave}
        >
          <Icon name="star" style={isSaved ? { fill: 'currentColor' } : undefined} />
        </button>
        <button
          className="act act-ico"
          id="pShare"
          aria-label={copy.share}
          title={copy.share}
          onClick={onShare}
        >
          <Icon name="share" />
        </button>
      </div>
      {spot && (
        <>
          <div className="wl">
            <div className="wl-when">{step === 0 ? copy.waterNearNow : copy.waterNearAt(view.clock(step * 15))}</div>
            <div className="wl-depth" style={{ color: UI_LEVEL_COLOR[level] }}>
              {currentDepth} cm
            </div>
            <div className="wl-line">{waterlineSentence(copy, currentDepth, view.mode)}</div>
          </div>
          <VehicleWaterGauge depthCm={currentDepth} onSelectMode={onSelectMode} />
          <ForecastSegment depths={spot.d} onSelect={onSelectStep} />
        </>
      )}
    </>
  );
});
