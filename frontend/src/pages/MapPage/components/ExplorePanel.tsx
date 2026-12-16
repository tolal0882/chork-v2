import { Icon } from '../../../components/Icon';
import { HOME, shelters, spots } from '../../../services/floodData';
import { distanceMeters } from '../../../lib/geometry';
import type { Ref } from '../../../types';
import { useView } from '../ViewContext';
import { ForecastSegment } from './ForecastSegment';
import { PlaceRow } from './PlaceRow';

interface ExplorePanelProps {
  category: number;
  installAvailable: boolean;
  onOpen: (ref: Ref) => void;
  onSelectStep: (step: number) => void;
  onInstall: () => void;
}

const shelterRefs = (): Ref[] => shelters.map((_, i) => ({ kind: 'h', i }));

/** The Explore panel: rain summary, forecast selector, and category or default lists. */
export function ExplorePanel({ category, installAvailable, onOpen, onSelectStep, onInstall }: ExplorePanelProps) {
  const { copy, step } = useView();
  const floodRefs = (): Ref[] =>
    spots.map((_, i): Ref => ({ kind: 's', i })).sort((a, b) => spots[b.i].d[step] - spots[a.i].d[step]);

  const list =
    category < 0
      ? null
      : category === 3
        ? floodRefs()
        : shelterRefs().filter(
            (ref) =>
              category === 0 ||
              (category === 1 && shelters[ref.i].ty === 'P') ||
              (category === 2 && shelters[ref.i].ty === 'K'),
          );
  const alerts = floodRefs().slice(0, 3);
  const nearby = shelterRefs()
    .sort((a, b) => distanceMeters(HOME, shelters[a.i].p) - distanceMeters(HOME, shelters[b.i].p))
    .slice(0, 4);
  const rows = (refs: Ref[]) => refs.map((ref) => <PlaceRow key={ref.kind + ref.i} target={ref} onOpen={onOpen} />);

  return (
    <>
      <div className="rain">
        <span className="ico">
          <Icon name="cloud" />
        </span>
        <span>
          <b>{step ? copy.rainNow(step) : copy.rainSoon}</b>
          <span className="sub">{copy.rainSub}</span>
        </span>
      </div>
      <ForecastSegment onSelect={onSelectStep} />
      {list ? (
        <>
          <div className="sec">{copy.chips[category]}</div>
          <div className="list">{rows(list)}</div>
        </>
      ) : (
        <>
          <div className="sec">{copy.alerts}</div>
          <div className="list">{rows(alerts)}</div>
          <div className="sec">{copy.shelters}</div>
          <div className="list">{rows(nearby)}</div>
          <div className="list">
            <PlaceRow target={{ kind: 'p', i: 0 }} onOpen={onOpen} />
          </div>
        </>
      )}
      {installAvailable && (
        <button className="act" id="install" onClick={onInstall}>
          <Icon name="download" />
          {copy.install}
        </button>
      )}
      <div className="note">{copy.demo}</div>
    </>
  );
}
