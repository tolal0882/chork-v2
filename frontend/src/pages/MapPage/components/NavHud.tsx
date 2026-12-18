import { useMemo, type RefObject } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { extractManeuvers, type ManeuverKind } from '../../../lib/geometry';
import { LIVE_HEADING, cardinalOf, spots } from '../../../services/floodData';
import type { AppState, NavRuntime } from '../../../types';
import { useView } from '../ViewContext';
import { VehicleWaterGauge } from './VehicleWaterGauge';

const MANEUVER_ICON: Record<ManeuverKind, IconName> = {
  straight: 'up',
  left: 'left',
  right: 'right',
  slleft: 'slleft',
  slright: 'slright',
  uturn: 'uturn',
  arrive: 'flag',
};

interface NavHudProps {
  state: AppState;
  nav: RefObject<NavRuntime>;
  /** Changes about six times a second while navigating, to refresh the readouts. */
  tick: number;
  onExit: () => void;
  onRecenter: () => void;
}

/**
 * Chrok's signature "Water ahead" HUD: next turn + live bike waterline gauge
 * for the next flooded stretch ahead, with submerged teal trip summary below.
 */
export function NavHud({ state, nav, onExit, onRecenter }: NavHudProps) {
  const view = useView();
  const { copy, step } = view;
  const route = state.R;
  const path = nav.current.path;
  const progress = nav.current.progress;
  const active = state.view === 'nav' && Boolean(route) && Boolean(path) && Boolean(state.cur);

  const maneuvers = useMemo(() => (path ? extractManeuvers(path) : []), [path]);

  let instruction = null;
  let summary = null;
  if (active && route && path && state.cur) {
    const totalKm = state.sel === 'fast' ? route.fk : state.sel === 'alt' ? route.ak : route.dk;
    const remainingMin = Math.max(0, Math.round(view.eta(route, state.sel) * (1 - progress)));
    const destination = view.nameOf(view.resolve(state.cur));
    const facing = LIVE_HEADING.deg !== null ? ` · ${cardinalOf(LIVE_HEADING.deg)} ${Math.round(LIVE_HEADING.deg)}°` : '';

    // Determine water ahead for the active route at the current forecast step
    const hitList = state.sel === 'fast' ? route.hitF : route.hitD;
    const aheadWater = view.maxWater(route, state.sel);
    const worstSpotIdx = hitList.reduce<number | null>((best, idx) => {
      if (best === null) return idx;
      return (spots[idx]?.d[step] ?? 0) > (spots[best]?.d[step] ?? 0) ? idx : best;
    }, null);
    const worstSpotName = worstSpotIdx !== null && spots[worstSpotIdx] ? view.nameOf(spots[worstSpotIdx]) : null;

    if (nav.current.arrived) {
      instruction = (
        <div className="nt">
          <div className="nt-main">
            <span className="ni">
              <Icon name="flag" />
            </span>
            <div>
              <div className="dist">{copy.arrived}</div>
              <div className="st">{destination}</div>
            </div>
          </div>
        </div>
      );
      summary = { big: `0 ${copy.min}`, meta: view.clock(0) };
    } else {
      const foundIdx = maneuvers.findIndex((m) => m.progress > progress + 0.005);
      const currentM =
        foundIdx >= 0
          ? maneuvers[foundIdx]
          : (maneuvers[maneuvers.length - 1] ?? { progress: 1, distMeters: path.total, kind: 'arrive' as ManeuverKind });
      const nextM = foundIdx >= 0 ? maneuvers[foundIdx + 1] : undefined;
      const toNext = Math.max(0, currentM.distMeters - progress * path.total);
      const label =
        currentM.kind === 'arrive'
          ? `${copy.turnArrive} ${destination}`
          : copy.turns[currentM.kind];

      const isDry = aheadWater < 5;

      instruction = (
        <>
          <div className={`nt${isDry ? ' dry' : ' wet'}`}>
            <div className="nt-main">
              <span className="ni">
                <Icon name={MANEUVER_ICON[currentM.kind]} />
              </span>
              <div className="nt-copy">
                <div className="dist">{view.formatMeters(toNext)}</div>
                <div className="st">{label}</div>
              </div>
            </div>
            <div className="nt-water">
              <div className="nt-water-info">
                <span className="nt-water-kicker">{isDry ? copy.dryStretch : copy.waterAhead}</span>
                <strong className="nt-water-depth">
                  {isDry ? '0 cm' : `${aheadWater} cm`}
                  {worstSpotName && !isDry ? <small> · {worstSpotName}</small> : null}
                </strong>
              </div>
              <VehicleWaterGauge depthCm={aheadWater} mode={state.mode} compact />
            </div>
          </div>
          {nextM && (
            <div className="then">
              {copy.then} <Icon name={MANEUVER_ICON[nextM.kind]} />
            </div>
          )}
        </>
      );
      summary = {
        big: `${remainingMin} ${copy.min}`,
        meta: `${(totalKm * (1 - progress)).toFixed(1)} ${copy.km} · ${view.clock(remainingMin)} ${copy.arr}${facing}`,
      };
    }
  }

  return (
    <>
      <div className="navtop" id="navTop" hidden={state.view !== 'nav'}>
        {instruction}
      </div>
      <button className="recenter glass" id="recenter" hidden={state.view !== 'nav' || state.follow} onClick={onRecenter}>
        <Icon name="nav" />
        {copy.recenter}
      </button>
      <div className="navbot glass" id="navBot" hidden={state.view !== 'nav'}>
        <div>
          <div className="big">{summary?.big}</div>
          <div className="m">{summary?.meta}</div>
        </div>
        <button className="exit" id="exitNav" onClick={onExit}>
          {copy.exit}
        </button>
      </div>
    </>
  );
}
