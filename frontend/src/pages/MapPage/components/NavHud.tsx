import type { RefObject } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { LIVE_HEADING, cardinalOf } from '../../../services/floodData';
import type { AppState, NavRuntime } from '../../../types';
import { useView } from '../ViewContext';

const TURN_PROGRESS = [0, 0.18, 0.42, 0.68, 1];
const TURN_ICONS: IconName[] = ['up', 'right', 'slleft', 'right', 'flag'];

interface NavHudProps {
  state: AppState;
  nav: RefObject<NavRuntime>;
  /** Changes about six times a second while navigating, to refresh the readouts. */
  tick: number;
  onExit: () => void;
  onRecenter: () => void;
}

/** Turn-by-turn instruction card, trip summary, and the recenter button. */
export function NavHud({ state, nav, onExit, onRecenter }: NavHudProps) {
  const view = useView();
  const { copy } = view;
  const route = state.R;
  const progress = nav.current.progress;
  const active = state.view === 'nav' && Boolean(route) && Boolean(nav.current.path) && Boolean(state.cur);

  let instruction = null;
  let summary = null;
  if (active && route && state.cur) {
    const total = state.sel === 'fast' ? route.fk : state.sel === 'alt' ? route.ak : route.dk;
    const remainingMin = Math.max(0, Math.round(view.eta(route, state.sel) * (1 - progress)));
    const destination = view.nameOf(view.resolve(state.cur));
    const facing = LIVE_HEADING.deg !== null ? ` · ${cardinalOf(LIVE_HEADING.deg)} ${Math.round(LIVE_HEADING.deg)}°` : '';
    if (progress >= 1) {
      instruction = (
        <div className="nt">
          <span className="ni">
            <Icon name="flag" />
          </span>
          <div>
            <div className="dist">{copy.arrived}</div>
            <div className="st">{destination}</div>
          </div>
        </div>
      );
      summary = { big: `0 ${copy.min}`, meta: view.clock(0) };
    } else {
      let next = TURN_PROGRESS.findIndex((x) => x > progress);
      if (next < 1) next = TURN_PROGRESS.length - 1;
      const upcoming = Math.min(4, next);
      const toNext = (TURN_PROGRESS[next] - progress) * total * 1000;
      instruction = (
        <>
          <div className="nt">
            <span className="ni">
              <Icon name={TURN_ICONS[upcoming]} />
            </span>
            <div>
              <div className="dist">{view.formatMeters(toNext)}</div>
              <div className="st">{upcoming === 4 ? `${copy.steps[4]} ${destination}` : copy.steps[upcoming]}</div>
            </div>
          </div>
          {upcoming < 4 && (
            <div className="then">
              {copy.then} <Icon name={TURN_ICONS[upcoming + 1]} />
            </div>
          )}
        </>
      );
      summary = {
        big: `${remainingMin} ${copy.min}`,
        meta: `${(total * (1 - progress)).toFixed(1)} ${copy.km} · ${view.clock(remainingMin)} ${copy.arr}${facing}`,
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
