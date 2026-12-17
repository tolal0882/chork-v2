import { useEffect, useState } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { HOME, shelters, spots } from '../../../services/floodData';
import { fetchFloodImpact, type RemoteFloodImpactZone } from '../../../services/apiClient';
import { distanceMeters } from '../../../lib/geometry';
import type { LatLng, Ref } from '../../../types';
import { useView } from '../ViewContext';
import { PlaceRow } from './PlaceRow';

const CHIP_ICONS: IconName[] = ['shelter', 'fuel', 'market', 'drop'];

interface ExplorePanelProps {
  category: number;
  installAvailable: boolean;
  onOpen: (ref: Ref) => void;
  onFocusLocation?: (latLng: LatLng) => void;
  onSelectCategory: (index: number) => void;
  onInstall: () => void;
}

const shelterRefs = (): Ref[] => shelters.map((_, i) => ({ kind: 'h', i }));

const SEVERITY_COLOR: Record<string, string> = {
  Critical: '#EA4335',
  High: '#F97316',
  Moderate: '#F59E0B',
  Low: '#22C55E',
};

/** The Explore panel: rain summary, category chips, and category or default lists. */
export function ExplorePanel({ category, installAvailable, onOpen, onFocusLocation, onSelectCategory, onInstall }: ExplorePanelProps) {
  const view = useView();
  const { copy, step, lang } = view;
  const [impactZones, setImpactZones] = useState<RemoteFloodImpactZone[] | null>(null);

  useEffect(() => {
    let active = true;
    const refreshImpact = () => {
      fetchFloodImpact(step).then((zones) => {
        if (active && zones?.length) setImpactZones(zones);
      });
    };
    refreshImpact();
    const timer = window.setInterval(refreshImpact, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [step]);

  const floodRefs = (): Ref[] =>
    spots.map((_, i): Ref => ({ kind: 's', i })).sort((a, b) => spots[b.i].d[step] - spots[a.i].d[step]);

  const handleOpenImpactZone = (zone: RemoteFloodImpactZone) => {
    const target: LatLng = [zone.lat, zone.lng];
    const matchedIdx = spots.findIndex((s) => distanceMeters(s.p, target) < 350);
    if (matchedIdx >= 0) {
      onOpen({ kind: 's', i: matchedIdx });
    } else {
      onFocusLocation?.(target);
    }
  };

  const renderImpactRows = (zones: RemoteFloodImpactZone[]) =>
    zones.map((z) => {
      const color = SEVERITY_COLOR[z.severity] ?? '#22C55E';
      const title = lang === 'km' && z.name_km ? z.name_km : z.name;
      const dist = view.formatMeters(distanceMeters(HOME, [z.lat, z.lng]));
      return (
        <button key={`imp-${z.id}`} className="row" onClick={() => handleOpenImpactZone(z)}>
          <span className="ic" style={{ background: `color-mix(in srgb,${color} 22%,transparent)`, color }}>
            <Icon name="drop" />
          </span>
          <span>
            <span className="t">{title}</span>
            <span className="m">
              {z.predicted_depth_cm} cm · {z.severity} ({z.impact_pct}%) · {z.khan}
            </span>
          </span>
          <span className="r">{dist}</span>
        </button>
      );
    });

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
      <div className="chips sheet-chips" id="chips">
        {copy.chips.map((label, index) => (
          <button
            key={label}
            className="chip chip-expand"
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
          <div className="sec">{copy.chips[category]}</div>
          <div className="list">
            {category === 3 && impactZones?.length ? renderImpactRows(impactZones) : rows(list)}
          </div>
        </>
      ) : (
        <>
          <div className="sec">{copy.alerts}</div>
          <div className="list">
            {impactZones?.length ? renderImpactRows(impactZones.slice(0, 5)) : rows(alerts)}
          </div>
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
