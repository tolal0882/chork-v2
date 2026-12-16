import type { CSSProperties } from 'react';
import { Icon } from '../../../components/Icon';
import { LEVEL_COLOR, levelOf } from '../../../lib/floodRisk';
import { routeTrafficTone } from '../../../lib/map/routeLayer';
import { spots } from '../../../services/floodData';
import type { RouteKind, RouteModel } from '../../../types';
import { useView } from '../ViewContext';
import { ForecastSegment } from './ForecastSegment';

interface DirectionsPanelProps {
  route: RouteModel;
  selected: RouteKind;
  loading?: boolean;
  onSelectRoute: (kind: RouteKind) => void;
  onSelectStep: (step: number) => void;
  onStart: () => void;
}

function RouteCard({
  route,
  kind,
  selected,
  loading,
  onSelect,
}: {
  route: RouteModel;
  kind: RouteKind;
  selected: RouteKind;
  loading?: boolean;
  onSelect: (kind: RouteKind) => void;
}) {
  const view = useView();
  const { copy, step } = view;
  const avoided = kind === 'dry' ? route.hitF.filter((i) => !route.hitD.includes(i)).length : route.hitF.length;
  const water = view.maxWater(route, kind);
  const minutes = view.eta(route, kind);
  const crossed = route.hitF.filter((i) => (spots[i].d[step] ?? 0) >= 10).length;
  const message =
    kind === 'dry' ? copy.avoids(avoided) : kind === 'fast' ? copy.fastSub(crossed) : copy.altSub;
  const congs = kind === 'dry' ? route.congD : kind === 'fast' ? route.congF : route.congA;
  const cardColor = routeTrafficTone(congs, kind === 'dry' ? 'var(--brand)' : 'var(--mute)');
  const distKm = kind === 'dry' ? route.dk : kind === 'fast' ? route.fk : route.ak;
  const label = kind === 'dry' ? copy.best : kind === 'fast' ? copy.fastest : copy.altRoute;
  return (
    <button
      className={`route${loading ? ' is-loading' : ''}`}
      aria-pressed={selected === kind}
      style={{ '--c': cardColor } as CSSProperties}
      onClick={() => onSelect(kind)}
    >
      <span className="rn">{label}</span>
      <span className="eta">
        {minutes}
        <small>{copy.min}</small>
      </span>
      <span className="m">
        {distKm.toFixed(1)} {copy.km} · {view.clock(minutes + step * 15)} {copy.arr}
      </span>
      <span className="m" style={{ color: LEVEL_COLOR[levelOf(water)], fontWeight: 600 }}>
        {message} · {copy.water} {water} cm
      </span>
    </button>
  );
}

/** The directions panel: forecast selector, 3 neural route cards, and Start. */
export function DirectionsPanel({ route, selected, loading, onSelectRoute, onSelectStep, onStart }: DirectionsPanelProps) {
  const { copy } = useView();
  return (
    <>
      <ForecastSegment onSelect={onSelectStep} />
      {loading && <div className="route-loading">{copy.calculating}</div>}
      <RouteCard route={route} kind="dry" selected={selected} loading={loading} onSelect={onSelectRoute} />
      <RouteCard route={route} kind="fast" selected={selected} loading={loading} onSelect={onSelectRoute} />
      <RouteCard route={route} kind="alt" selected={selected} loading={loading} onSelect={onSelectRoute} />
      <button className="go" id="go" onClick={onStart}>
        <Icon name="nav" />
        {copy.start}
      </button>
      <div className="note">{copy.demo}</div>
    </>
  );
}
