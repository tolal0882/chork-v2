import type { CSSProperties } from 'react';
import { Icon } from '../../../components/Icon';
import { COMPASS_SVG } from '../../../components/icons';
import type { IconName } from '../../../components/icons';
import type { AppState, LayerName } from '../../../types';
import { useView } from '../ViewContext';

const LAYER_ROWS: [LayerName, IconName, 'lTrafficShort' | 'lPlaces' | 'l3d' | 'lRadar'][] = [
  ['traffic', 'car', 'lTrafficShort'],
  ['places', 'pin', 'lPlaces'],
  ['b3d', 'cube', 'l3d'],
  ['radar', 'cloud', 'lRadar'],
];

export type LocateMode = 'idle' | 'located' | 'compass';

interface MapControlsProps {
  state: AppState;
  wide: boolean;
  hideFabs: boolean;
  mapFailed: boolean;
  locateMode: LocateMode;
  onToggleLayerPanel: () => void;
  onToggleLayer: (name: LayerName) => void;
  onLocate: () => void;
}

/** Right-hand buttons, the layers popover, and the combined Google Maps–style Locate/Compass button. */
export function MapControls(props: MapControlsProps) {
  const { state, wide, locateMode } = props;
  const { copy } = useView();
  const { view } = state;
  const searching = view === 'search';
  const navigating = view === 'nav';

  /* Phones push the buttons below the search/directions header. */
  const fabTop = view === 'dir' ? 186 : 76;
  const fabStyle: CSSProperties | undefined = wide ? undefined : { top: `${fabTop}px` };
  const layersStyle: CSSProperties | undefined = wide ? undefined : { top: `${innerHeight <= 720 ? fabTop + 58 : fabTop}px` };

  const locateLabel = locateMode === 'compass' ? copy.north : copy.yourLoc;

  return (
    <>
      <div className="fab-r high" id="fabTop" hidden={searching || navigating} style={fabStyle}>
        <button className="rb glass" id="layBtn" aria-label={copy.layers} onClick={props.onToggleLayerPanel}>
          <Icon name="layers" />
        </button>
      </div>

      <div className="layers glass" id="layers" hidden={!state.showLay} style={layersStyle}>
        <h3>{copy.layers}</h3>
        <button className="lay trow" aria-pressed={state.lay.flood} aria-label={copy.lFlood} onClick={() => props.onToggleLayer('flood')}>
          <span className="sq">
            <Icon name="drop" />
          </span>
          <span className="tx">
            {copy.lFlood}
            <small>{copy.lFloodSub}</small>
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
        <button
          className={`rb glass${locateMode !== 'idle' ? ' on' : ''}`}
          id="locate"
          aria-label={locateLabel}
          title={locateLabel}
          aria-pressed={locateMode !== 'idle'}
          onClick={props.onLocate}
        >
          {locateMode === 'compass' ? (
            <span dangerouslySetInnerHTML={{ __html: COMPASS_SVG }} />
          ) : locateMode === 'located' ? (
            <Icon name="nav" />
          ) : (
            <Icon name="locate" />
          )}
        </button>
      </div>
    </>
  );
}
