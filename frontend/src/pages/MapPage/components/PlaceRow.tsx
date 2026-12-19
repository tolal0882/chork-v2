import { memo, type ReactNode } from 'react';
import { Icon } from '../../../components/Icon';
import type { IconName } from '../../../components/icons';
import { SHICON } from '../../../data/places';
import { levelOf } from '../../../lib/floodRisk';
import type { FloodSpot, Place, Ref, Shelter } from '../../../types';
import { UI_LEVEL_COLOR } from '../uiLevel';
import { useView } from '../ViewContext';

interface FloodRowProps {
  depthCm: number;
  title: string;
  /** District, when the data has one. */
  district?: string;
  distance: string;
  onClick: () => void;
}

/** One flood in a list: depth coloured by level, street, district and distance. */
export const FloodRow = memo(function FloodRow({ depthCm, title, district, distance, onClick }: FloodRowProps) {
  return (
    <button className="row frow" onClick={onClick}>
      <span className="fdepth" style={{ color: UI_LEVEL_COLOR[levelOf(depthCm)] }}>
        {depthCm} cm
      </span>
      <span className="fbody">
        <span className="t">{title}</span>
        {district ? <span className="m">{district}</span> : null}
      </span>
      <span className="r">{distance}</span>
    </button>
  );
});

interface PlaceRowProps {
  target: Ref;
  /** Replaces the trailing distance (used for the "recent" clock icon). */
  right?: ReactNode;
  onOpen: (ref: Ref) => void;
}

/** One tappable result row for a place, shelter or flood spot. */
export const PlaceRow = memo(function PlaceRow({ target, right, onOpen }: PlaceRowProps) {
  const view = useView();
  const { copy, step } = view;
  const record = view.resolve(target);

  if (target.kind === 's') {
    const spot = record as FloodSpot;
    return (
      <FloodRow
        depthCm={spot.d[step] ?? 0}
        title={view.nameOf(record)}
        distance={view.distance(record)}
        onClick={() => onOpen(target)}
      />
    );
  }

  let icon: IconName = 'pin';
  let subtitle: string;
  if (target.kind === 'h') {
    const shelter = record as Shelter;
    icon = SHICON[shelter.ty] as IconName;
    subtitle = copy.type[shelter.ty];
  } else {
    subtitle = (record as Place).sub || copy.type.p;
  }

  return (
    <button className="row" onClick={() => onOpen(target)}>
      <span className="ic">
        <Icon name={icon} />
      </span>
      <span>
        <span className="t">{view.nameOf(record)}</span>
        <span className="m">{subtitle}</span>
      </span>
      <span className="r">{right ?? view.distance(record)}</span>
    </button>
  );
});
