import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { HOME, shelters, spots } from '../../../services/floodData';
import { fetchFloodImpact, startVisibilityPolling, type RemoteFloodImpactZone } from '../../../services/apiClient';
import { distanceMeters } from '../../../lib/geometry';
import type { LatLng, Ref } from '../../../types';
import { highestPartReached } from '../waterline';
import { useView } from '../ViewContext';
import { FloodRow, PlaceRow } from './PlaceRow';

const CHIP_ICONS: IconName[] = ['shelter', 'fuel', 'market', 'drop'];

interface ExplorePanelProps {
  category: number;
  onOpen: (ref: Ref) => void;
  onFocusLocation?: (latLng: LatLng) => void;
  onSelectCategory: (index: number) => void;
}

const SHELTER_REFS: Ref[] = shelters.map((_, i) => ({ kind: 'h', i }));
const FUEL_REFS: Ref[] = SHELTER_REFS.filter((ref) => shelters[ref.i].ty === 'P');
const MARKET_REFS: Ref[] = SHELTER_REFS.filter((ref) => shelters[ref.i].ty === 'K');
const HOME_REF: Ref = { kind: 'p', i: 0 };

/** The Explore panel: rain summary, category chips, and category or default lists. */
export const ExplorePanel = memo(function ExplorePanel({ category, onOpen, onFocusLocation, onSelectCategory }: ExplorePanelProps) {
  const view = useView();
  const { copy, step, lang, mode, homeRev, floodRev } = view;
  const [impactZones, setImpactZones] = useState<RemoteFloodImpactZone[] | null>(null);

  useEffect(() => {
    let active = true;
    const refreshImpact = () => {
      fetchFloodImpact(step).then((zones) => {
        if (active && zones?.length) setImpactZones([...zones].sort((a, b) => b.predicted_depth_cm - a.predicted_depth_cm));
      });
    };
    const stopPolling = startVisibilityPolling(refreshImpact, 15_000);
    return () => {
      active = false;
      stopPolling();
    };
  }, [step]);

  const floodRefs = useMemo<Ref[]>(
    () => spots.map((_, i): Ref => ({ kind: 's', i })).sort((a, b) => spots[b.i].d[step] - spots[a.i].d[step]),
    [step, floodRev],
  );

  const handleOpenImpactZone = useCallback(
    (zone: RemoteFloodImpactZone) => {
      const target: LatLng = [zone.lat, zone.lng];
      const matchedIdx = spots.findIndex((s) => distanceMeters(s.p, target) < 350);
      if (matchedIdx >= 0) {
        onOpen({ kind: 's', i: matchedIdx });
      } else {
        onFocusLocation?.(target);
      }
    },
    [onOpen, onFocusLocation],
  );

  const list = useMemo(() => {
    if (category < 0) return null;
    if (category === 3) return floodRefs;
    if (category === 1) return FUEL_REFS;
    if (category === 2) return MARKET_REFS;
    return SHELTER_REFS;
  }, [category, floodRefs]);

  const alerts = useMemo(() => floodRefs.slice(0, 3), [floodRefs]);

  const nearby = useMemo(
    () =>
      [...SHELTER_REFS]
        .sort((a, b) => distanceMeters(HOME, shelters[a.i].p) - distanceMeters(HOME, shelters[b.i].p))
        .slice(0, 4),
    [homeRev],
  );

  const topImpactZones = useMemo(() => (impactZones?.length ? impactZones.slice(0, 5) : null), [impactZones]);

  const renderImpactRows = (zones: RemoteFloodImpactZone[]) =>
    zones.map((z) => (
      <FloodRow
        key={`imp-${z.id}`}
        depthCm={z.predicted_depth_cm}
        title={lang === 'km' && z.name_km ? z.name_km : z.name}
        district={z.khan}
        distance={view.formatMeters(distanceMeters(HOME, [z.lat, z.lng]))}
        onClick={() => handleOpenImpactZone(z)}
      />
    ));

  /* The line under the Floods heading names the highest vehicle mark the deepest flood reaches. */
  const deepest = impactZones?.length ? impactZones[0].predicted_depth_cm : floodRefs.length ? (spots[floodRefs[0].i].d[step] ?? 0) : 0;
  const reachedPart = highestPartReached(copy, deepest, mode);

  const rows = (refs: Ref[]) => refs.map((ref) => <PlaceRow key={ref.kind + ref.i} target={ref} onOpen={onOpen} />);

  return (
    <>
      <div className={`chips sheet-chips${category >= 0 ? ' has-sel' : ''}`} id="chips">
        {copy.chips.map((label, index) => (
          <button
            key={label}
            className="chip chip-labeled"
            aria-pressed={category === index}
            aria-label={label}
            title={label}
            onClick={() => onSelectCategory(index)}
          >
            <Icon name={CHIP_ICONS[index]} />
            <span className="chip-lbl">{label}</span>
          </button>
        ))}
      </div>
      {list ? (
        <>
          {category === 3 ? (
            <div className="sec-head">
              <h2 className="sec">{step === 0 ? copy.floodsNow : copy.floodsAt(view.clock(step * 15))}</h2>
              {reachedPart ? <p className="sec-sub">{copy.floodsReach(reachedPart)}</p> : null}
            </div>
          ) : (
            <h2 className="sec">{copy.chips[category]}</h2>
          )}
          <div className="list">
            {category === 3 && impactZones?.length ? renderImpactRows(impactZones) : rows(list)}
          </div>
        </>
      ) : (
        <>
          <h2 className="sec">{copy.alerts}</h2>
          <div className="list">
            {topImpactZones ? renderImpactRows(topImpactZones) : rows(alerts)}
          </div>
          <h2 className="sec">{copy.shelters}</h2>
          <div className="list">{rows(nearby)}</div>
          <div className="list">
            <PlaceRow target={HOME_REF} onOpen={onOpen} />
          </div>
        </>
      )}
      <div className="note">{copy.demo}</div>
    </>
  );
});
