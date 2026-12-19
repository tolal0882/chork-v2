import { memo, useMemo } from 'react';
import { FORECAST_STEPS, levelOf } from '../../../lib/floodRisk';
import { spots } from '../../../services/floodData';
import type { RouteKind, RouteModel } from '../../../types';
import { UI_LEVEL_COLOR } from '../uiLevel';
import { useView, type ViewContextValue } from '../ViewContext';
import { ForecastSegment } from './ForecastSegment';

interface DirectionsPanelProps {
  route: RouteModel;
  selected: RouteKind;
  loading?: boolean;
  onSelectRoute: (kind: RouteKind) => void;
  onSelectStep: (step: number) => void;
  onStart: () => void;
}

/** The dry route is only called "Dry route" while its water stays under 10 cm. */
const DRY_LIMIT_CM = 10;

const hitsOf = (route: RouteModel, kind: RouteKind): number[] =>
  kind === 'fast' ? route.hitF : kind === 'alt' ? route.hitA : route.hitD;

const distanceOf = (route: RouteModel, kind: RouteKind): number =>
  kind === 'fast' ? route.fk : kind === 'alt' ? route.ak : route.dk;

interface RouteFacts {
  kind: RouteKind;
  minutes: number;
  water: number;
  km: number;
}

function routeFacts(view: ViewContextValue, route: RouteModel, kind: RouteKind): RouteFacts {
  return { kind, minutes: view.eta(route, kind), water: view.maxWater(route, kind), km: distanceOf(route, kind) };
}

/** Balanced earns a card only when it is quicker, drier or shorter than both other routes. */
function balancedBeatsOthers(facts: RouteFacts[]): boolean {
  const alt = facts.find((f) => f.kind === 'alt');
  const others = facts.filter((f) => f.kind !== 'alt');
  if (!alt || !others.length) return Boolean(alt);
  return (
    others.every((o) => alt.minutes < o.minutes) || others.every((o) => alt.water < o.water) || others.every((o) => alt.km < o.km)
  );
}

function routeName(view: ViewContextValue, facts: RouteFacts): string {
  const { copy } = view;
  if (facts.kind === 'fast') return copy.routeFast;
  if (facts.kind === 'alt') return copy.routeBalanced;
  return facts.water < DRY_LIMIT_CM ? copy.routeDry : copy.routeDriest;
}

function startLabel(view: ViewContextValue, facts: RouteFacts | undefined): string {
  const { copy } = view;
  if (!facts) return copy.start;
  if (facts.kind === 'fast') return copy.startFast;
  if (facts.kind === 'alt') return copy.startBalanced;
  return facts.water < DRY_LIMIT_CM ? copy.startDry : copy.startDriest;
}

const RouteCard = memo(function RouteCard({
  route,
  facts,
  selected,
  loading,
  onSelect,
}: {
  route: RouteModel;
  facts: RouteFacts;
  selected: RouteKind;
  loading?: boolean;
  onSelect: (kind: RouteKind) => void;
}) {
  const view = useView();
  const { copy, step } = view;
  const { kind, minutes, water, km } = facts;

  /* Name the deepest flooded spot on this route, if the route passes one. */
  const worstSpot = hitsOf(route, kind).reduce<number | null>(
    (best, idx) => (best === null || (spots[idx]?.d[step] ?? 0) > (spots[best]?.d[step] ?? 0) ? idx : best),
    null,
  );
  const waterLine =
    water <= 0 ? copy.noWaterRoute : worstSpot !== null ? copy.waterAt(water, view.nameOf(spots[worstSpot])) : copy.waterOnWay(water);

  return (
    <button className={`route${loading ? ' is-loading' : ''}`} aria-pressed={selected === kind} onClick={() => onSelect(kind)}>
      <span className="rn">{routeName(view, facts)}</span>
      <span className="eta">
        {minutes} {copy.min}
      </span>
      <span className="rw" style={{ color: UI_LEVEL_COLOR[levelOf(water)] }}>
        {waterLine}
      </span>
      <span className="m">{copy.routeMeta(`${km.toFixed(1)} ${copy.km}`, view.clock(minutes + step * 15))}</span>
    </button>
  );
});

/** The directions panel: when to leave, the forecast, 1-3 route cards, and Start. */
export const DirectionsPanel = memo(function DirectionsPanel({ route, selected, loading, onSelectRoute, onSelectStep, onStart }: DirectionsPanelProps) {
  const view = useView();
  const { copy, floodRev, step } = view;
  const isInitialLoading = Boolean(route.placeholder);
  const isBusy = Boolean(loading || isInitialLoading);
  const kinds = route.availableKinds?.length ? route.availableKinds : (['dry', 'fast'] as RouteKind[]);
  const facts = kinds.map((kind) => routeFacts(view, route, kind));
  const showBalanced = selected === 'alt' || balancedBeatsOthers(facts);
  const shown = facts.filter((f) => f.kind !== 'alt' || showBalanced);
  const hitIndices = hitsOf(route, selected);
  const routeDepths = useMemo(
    () =>
      hitIndices.length
        ? FORECAST_STEPS.map((s) => hitIndices.reduce((mx, idx) => Math.max(mx, spots[idx]?.d[s] ?? 0), 0))
        : undefined,
    [hitIndices, floodRev],
  );
  return (
    <>
      <h2 className="sec">{step === 0 ? copy.leaveNow : copy.leaveAt(view.clock(step * 15))}</h2>
      <ForecastSegment depths={routeDepths} onSelect={onSelectStep} />
      {!isInitialLoading &&
        shown.map((f) => <RouteCard key={f.kind} route={route} facts={f} selected={selected} loading={loading} onSelect={onSelectRoute} />)}
      <button className={`go${isBusy ? ' is-loading' : ''}`} id="go" disabled={isBusy} onClick={onStart}>
        {isBusy ? <span className="btn-spin" aria-hidden="true" /> : null}
        {isBusy ? copy.calculating : startLabel(view, facts.find((f) => f.kind === selected))}
      </button>
      <div className="note">{copy.demo}</div>
    </>
  );
});
