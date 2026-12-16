import { Icon } from '../../../components/Icon';
import { places, shelters, spots } from '../../../services/floodData';
import type { AppState, Ref, Shelter } from '../../../types';
import { useView } from '../ViewContext';
import { PlaceRow } from './PlaceRow';

const everything = (purpose: AppState['searchPurpose']): Ref[] => [
  ...places.map((_, i): Ref => ({ kind: 'p', i })).filter((ref) => ref.i > 0),
  ...shelters.map((_, i): Ref => ({ kind: 'h', i })),
  ...(purpose === 'place' ? spots.map((_, i): Ref => ({ kind: 's', i })) : []),
];

interface SearchResultsProps {
  open: boolean;
  query: string;
  purpose: AppState['searchPurpose'];
  onOpen: (ref: Ref) => void;
}

/** The full-screen search panel: matches for the query, or recent places. */
export function SearchResults({ open, query, purpose, onOpen }: SearchResultsProps) {
  const view = useView();
  const { copy } = view;
  const needle = query.trim().toLowerCase();

  let body = null;
  if (open && !needle) {
    const clock = <Icon name="clock" style={{ width: 16, height: 16, color: 'var(--mute)' }} />;
    body = (
      <>
        <div className="sec">{purpose === 'destination' ? copy.chooseDestination : copy.recents}</div>
        <div className="list">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <PlaceRow key={i} target={{ kind: 'p', i }} right={clock} onOpen={onOpen} />
          ))}
        </div>
      </>
    );
  } else if (open) {
    const results = everything(purpose).filter((ref) => {
      const record = view.resolve(ref);
      const kind = ref.kind === 'h' ? copy.type[(record as Shelter).ty] : '';
      return `${record.n} ${record.k} ${'sub' in record ? record.sub || '' : ''} ${kind}`.toLowerCase().includes(needle);
    });
    body = (
      <>
        <div className="sec">{copy.results}</div>
        <div className="list">
          {results.length ? (
            results.map((ref) => <PlaceRow key={ref.kind + ref.i} target={ref} onOpen={onOpen} />)
          ) : (
            <div className="sub" style={{ padding: '12px 0' }}>
              {copy.none}
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="spanel glass" id="spanel" hidden={!open}>
      {body}
    </div>
  );
}
