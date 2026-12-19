import { memo, useMemo, type RefObject } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { extractManeuvers, type ManeuverKind } from '../../../lib/geometry';
import { levelOf } from '../../../lib/floodRisk';
import type { NavRuntime, Ref, RouteKind, RouteModel } from '../../../types';
import { marksReached, vehicleOf } from '../waterline';
import { useView } from '../ViewContext';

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
  active: boolean;
  route: RouteModel | null;
  cur: Ref | null;
  sel: RouteKind;
  mode: number;
  follow: boolean;
  nav: RefObject<NavRuntime>;
  /** Changes about six times a second while navigating, to refresh the readouts. */
  tick: number;
  onExit: () => void;
  onRecenter: () => void;
}

/**
 * Turn panel (next turn and what water is ahead on this route) plus the trip bar.
 * The panel is solid green, amber or red by water level, even at 100% glass.
 */
export const NavHud = memo(function NavHud({ active: isNavView, route, cur, sel, mode, follow, nav, onExit, onRecenter }: NavHudProps) {
  const view = useView();
  const { copy } = view;
  const path = nav.current.path;
  const progress = nav.current.progress;
  const active = isNavView && Boolean(route) && Boolean(path) && Boolean(cur);

  const maneuvers = useMemo(() => (path ? extractManeuvers(path) : []), [path]);

  let instruction = null;
  let summary = null;
  if (active && route && path && cur) {
    const totalKm = sel === 'fast' ? route.fk : sel === 'alt' ? route.ak : route.dk;
    const remainingMin = Math.max(0, Math.round(view.eta(route, sel) * (1 - progress)));
    const destination = view.nameOf(view.resolve(cur));

    // Water ahead on the active route at the current forecast step, placed against the vehicle's marks
    const aheadWater = view.maxWater(route, sel);
    const parts = copy.parts[vehicleOf(mode)];
    const reached = marksReached(aheadWater, mode);
    const waterLine =
      aheadWater <= 0
        ? copy.noWaterNav
        : reached > 0
          ? copy.aheadOver(aheadWater, parts[reached - 1])
          : copy.aheadUnder(aheadWater, parts[0]);

    if (nav.current.arrived) {
      instruction = (
        <div className="nt safe">
          <div className="nt-main">
            <span className="ni">
              <Icon name="flag" />
            </span>
            <div className="nt-copy">
              <div className="st">{copy.arrived}</div>
              <div className="st-sub">{destination}</div>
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

      instruction = (
        <>
          <div className={`nt ${levelOf(aheadWater)}`}>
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
              <Icon name="drop" />
              <span>{waterLine}</span>
            </div>
          </div>
          {nextM && (
            <div className="then glass">
              {copy.then} <Icon name={MANEUVER_ICON[nextM.kind]} />
            </div>
          )}
        </>
      );
      summary = {
        big: `${remainingMin} ${copy.min}`,
        meta: copy.routeMeta(`${(totalKm * (1 - progress)).toFixed(1)} ${copy.km}`, view.clock(remainingMin)),
      };
    }
  }

  return (
    <>
      <div className="navtop" id="navTop" hidden={!isNavView}>
        {instruction}
      </div>
      <button className="recenter glass" id="recenter" hidden={!isNavView || follow} onClick={onRecenter}>
        <Icon name="nav" />
        {copy.recenter}
      </button>
      <div className="navbot glass" id="navBot" hidden={!isNavView}>
        <div>
          <div className="big">{summary?.big}</div>
          <div className="m">{summary?.meta}</div>
        </div>
        <button className="exit" id="exitNav" onClick={onExit}>
          {copy.end}
        </button>
      </div>
    </>
  );
});
