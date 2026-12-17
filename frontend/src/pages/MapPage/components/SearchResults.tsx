import { useEffect, useState } from 'react';
import { Icon } from '../../../components/Icon';
import { formatDistance } from '../../../i18n';
import { distanceMeters } from '../../../lib/geometry';
import { fetchNearbyPlaces, searchLivePlaces, type RemotePlace } from '../../../services/apiClient';
import { HOME, places, setCustomPin, shelters, spots } from '../../../services/floodData';
import type { AppState, Ref, Shelter } from '../../../types';
import { useView } from '../ViewContext';
import { PlaceRow } from './PlaceRow';

const everything = (purpose: AppState['searchPurpose']): Ref[] => [
  ...places.map((_, i): Ref => ({ kind: 'p', i })).filter((ref) => ref.i > 0),
  ...shelters.map((_, i): Ref => ({ kind: 'h', i })),
  ...(purpose === 'place' ? spots.map((_, i): Ref => ({ kind: 's', i })) : []),
];

const QUICK_CATEGORIES: { id: string; en: string; km: string }[] = [
  { id: 'restaurant', en: 'Restaurants', km: 'ភោជនីយដ្ឋាន' },
  { id: 'cafe', en: 'Cafes', km: 'កាហ្វេ' },
  { id: 'store', en: 'Stores', km: 'ហាងទំនិញ' },
  { id: 'market', en: 'Markets', km: 'ផ្សារ' },
  { id: 'hospital', en: 'Hospitals', km: 'មន្ទីរពេទ្យ' },
  { id: 'fuel', en: 'Fuel', km: 'សាំង' },
];

const CAT_BADGE: Record<string, string> = {
  restaurant: 'Restaurant',
  cafe: 'Cafe',
  store: 'Store',
  mall: 'Mall',
  market: 'Market',
  building: 'Building',
  hotel: 'Hotel',
  hospital: 'Hospital',
  pharmacy: 'Pharmacy',
  bank: 'Bank',
  fuel: 'Fuel',
  school: 'School',
  landmark: 'Landmark',
  office: 'Office',
};

interface SearchResultsProps {
  open: boolean;
  query: string;
  purpose: AppState['searchPurpose'];
  onOpen: (ref: Ref) => void;
}

/** The full-screen search panel: quick category discovery, local matches, and live 7,500+ Phnom Penh POI search. */
export function SearchResults({ open, query, purpose, onOpen }: SearchResultsProps) {
  const view = useView();
  const { copy, lang } = view;
  const needle = query.trim().toLowerCase();
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [nearbyHits, setNearbyHits] = useState<RemotePlace[]>([]);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [remoteHits, setRemoteHits] = useState<RemotePlace[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  useEffect(() => {
    if (!open) {
      setSelectedCat(null);
      setNearbyHits([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open || needle || !selectedCat) {
      setNearbyHits([]);
      setLoadingNearby(false);
      return;
    }
    let cancelled = false;
    setLoadingNearby(true);
    fetchNearbyPlaces(HOME[0], HOME[1], selectedCat, 25).then((rows) => {
      if (cancelled) return;
      setLoadingNearby(false);
      setNearbyHits(rows ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [open, needle, selectedCat]);

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setRemoteHits([]);
      setSearchingRemote(false);
      return;
    }
    let cancelled = false;
    setSearchingRemote(true);
    const timer = window.setTimeout(() => {
      searchLivePlaces(q, 25).then((rows) => {
        if (cancelled) return;
        setSearchingRemote(false);
        setRemoteHits(rows ?? []);
      });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const renderPoiRow = (p: RemotePlace) => {
    const distM = distanceMeters(HOME, [p.lat, p.lng]);
    const catLabel = CAT_BADGE[p.category] ?? p.category;
    const subLine = p.address || (p.subcategory && p.subcategory !== p.category ? `${catLabel} · ${p.subcategory}` : catLabel);
    const displayName = lang === 'km' && p.name_km ? p.name_km : p.name;
    return (
      <button
        key={`poi-${p.id}`}
        className="row"
        onClick={() => {
          const ref = setCustomPin([p.lat, p.lng], p.name, p.name_km || p.name, subLine);
          onOpen(ref);
        }}
      >
        <span className="ic" style={{ background: 'color-mix(in srgb,var(--brand) 14%,var(--chip))', color: 'var(--brand)' }}>
          <Icon name={p.category === 'fuel' ? 'fuel' : p.category === 'market' ? 'market' : p.category === 'mall' ? 'mall' : 'pin'} />
        </span>
        <span>
          <span className="t">{displayName}</span>
          <span className="m">{catLabel}{p.address ? ` · ${p.address}` : ''}</span>
        </span>
        <span className="r">{formatDistance(lang, distM)}</span>
      </button>
    );
  };

  let body = null;
  if (open && !needle) {
    const clock = <Icon name="clock" style={{ width: 16, height: 16, color: 'var(--mute)' }} />;
    const activeCatMeta = QUICK_CATEGORIES.find((c) => c.id === selectedCat);
    body = (
      <>
        <div className="spanel-cats" role="group" aria-label="Phnom Penh categories">
          {QUICK_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className="spanel-cat"
              aria-pressed={selectedCat === c.id}
              onClick={() => setSelectedCat((cur) => (cur === c.id ? null : c.id))}
            >
              {lang === 'km' ? c.km : c.en}
            </button>
          ))}
        </div>
        {selectedCat ? (
          <>
            <div className="sec">{lang === 'km' ? activeCatMeta?.km : activeCatMeta?.en}</div>
            <div className="list">
              {nearbyHits.map(renderPoiRow)}
              {!nearbyHits.length && (
                <div className="sub" style={{ padding: '12px 0' }}>
                  {loadingNearby ? copy.calculating : copy.none}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="sec">{purpose === 'destination' ? copy.chooseDestination : copy.recents}</div>
            <div className="list">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <PlaceRow key={i} target={{ kind: 'p', i }} right={clock} onOpen={onOpen} />
              ))}
            </div>
          </>
        )}
      </>
    );
  } else if (open) {
    const localResults = everything(purpose).filter((ref) => {
      const record = view.resolve(ref);
      const kind = ref.kind === 'h' ? copy.type[(record as Shelter).ty] : '';
      return `${record.n} ${record.k} ${'sub' in record ? record.sub || '' : ''} ${kind}`.toLowerCase().includes(needle);
    });
    const localNames = new Set(localResults.map((ref) => view.resolve(ref).n.toLowerCase()));
    const filteredRemote = remoteHits.filter((p) => !localNames.has(p.name.toLowerCase()));

    body = (
      <>
        <div className="sec">{copy.results}</div>
        <div className="list">
          {localResults.map((ref) => (
            <PlaceRow key={ref.kind + ref.i} target={ref} onOpen={onOpen} />
          ))}
          {filteredRemote.map(renderPoiRow)}
          {!localResults.length && !filteredRemote.length && (
            <div className="sub" style={{ padding: '12px 0' }}>
              {searchingRemote ? copy.calculating : copy.none}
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
