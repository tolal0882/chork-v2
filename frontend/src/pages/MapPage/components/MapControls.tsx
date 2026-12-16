import type { CSSProperties } from 'react';
import { Icon } from '../../../components/Icon';
import { COMPASS_SVG } from '../../../components/icons';
import type { IconName } from '../../../components/icons';
import { MAP_ATTRIBUTION } from '../../../lib/map/constants';
import type { AppState, LayerName } from '../../../types';
import { useView } from '../ViewContext';

const LAYER_ROWS: [LayerName, IconName, 'lFlood' | 'lShelters' | 'lPlaces' | 'l3d' | 'lRadar'][] = [
  ['flood', 'drop', 'lFlood'],
  ['shelters', 'shelter', 'lShelters'],
  ['places', 'pin', 'lPlaces'],
  ['b3d', 'cube', 'l3d'],
  ['radar', 'cloud', 'lRadar'],
];

interface MapControlsProps {
  state: AppState;
  wide: boolean;
  isDark: boolean;
  hideFabs: boolean;
  mapFailed: boolean;
  onToggleTheme: () => void;
  onToggleLayerPanel: () => void;
  onToggleLayer: (name: LayerName) => void;
  onResetCompass: () => void;
  onLocate: () => void;
  onDirections: () => void;
}

/** Right-hand buttons, the layers popover, and the map attribution. */
export function MapControls(props: MapControlsProps) {
  const { state, wide, isDark } = props;
  const { copy } = useView();
  const { view } = state;
  const searching = view === 'search';
  const navigating = view === 'nav';

  /* Phones push the buttons below the taller search/directions header. */
  const fabTop = view === 'dir' ? 214 : view === 'place' ? 76 : 128;
  const fabStyle: CSSProperties | undefined = wide ? undefined : { top: `${fabTop}px` };
  const layersStyle: CSSProperties | undefined = wide ? undefined : { top: `${innerHeight <= 720 ? fabTop + 58 : fabTop}px` };
  const themeLabel = isDark ? copy.themeToLight : copy.themeToDark;

  return (
    <>
      <div className="fab-r high" id="fabTop" hidden={searching} style={fabStyle}>
        <button className="rb glass" id="themeBtn" aria-label={themeLabel} aria-pressed={isDark} title={themeLabel} onClick={props.onToggleTheme}>
          <Icon name={isDark ? 'sun' : 'moon'} />
        </button>
        <button className="rb glass" id="layBtn" aria-label="Map layers" hidden={navigating} onClick={props.onToggleLayerPanel}>
          <Icon name="layers" />
        </button>
        <button
          className="rb glass"
          id="compass"
          aria-label={copy.north}
          title={copy.north}
          hidden={navigating}
          onClick={props.onResetCompass}
          dangerouslySetInnerHTML={{ __html: COMPASS_SVG }}
        />
      </div>

      <div className="layers glass" id="layers" hidden={!state.showLay} style={layersStyle}>
        <h3>{copy.layers}</h3>
        <button className="lay trow" aria-pressed={state.lay.traffic} aria-label={copy.lTraffic} onClick={() => props.onToggleLayer('traffic')}>
          <span className="sq">
            <Icon name="car" />
          </span>
          <span className="tx">
            {copy.lTraffic}
            <small>{copy.lTrafficSub}</small>
          </span>
          <span className="sw" aria-hidden="true" />
        </button>
        {LAYER_ROWS.map(([name, icon, label]) => (
          <button key={name} className="lay" aria-pressed={state.lay[name]} aria-label={copy[label]} onClick={() => props.onToggleLayer(name)}>
            <span className="sq">
              <Icon name={icon} />
            </span>
            {copy[label]}
          </button>
        ))}
      </div>

      <div
        className="fab-r low"
        id="fabBot"
        hidden={searching || navigating}
        style={props.hideFabs ? { opacity: 0, pointerEvents: 'none' } : undefined}
      >
        <button className="rb glass" id="locate" aria-label="Show my location" onClick={props.onLocate}>
          <Icon name="locate" />
        </button>
        <button className="rb glass dirb" id="dirFab" aria-label="Directions" hidden={view !== 'explore'} onClick={props.onDirections}>
          <Icon name="dir" />
        </button>
      </div>

      <div className="attr" id="attr" hidden={navigating || props.mapFailed} dangerouslySetInnerHTML={{ __html: MAP_ATTRIBUTION }} />
    </>
  );
}
