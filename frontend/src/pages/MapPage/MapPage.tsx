import { useEffect, type CSSProperties } from 'react';
import maplibreCss from 'maplibre-gl/dist/maplibre-gl.css?inline';
import tokensCss from '../../styles/tokens.css?inline';
import baseCss from '../../styles/base.css?inline';
import dashboardCss from '../../styles/dashboard.css?inline';
import responsiveCss from '../../styles/responsive.css?inline';
import { applyGlassLevel } from '../../hooks/useLiquidGlass';
import { STORM_TINT } from '../../lib/floodRisk';
import { DirectionsPanel } from './components/DirectionsPanel';
import { ExplorePanel } from './components/ExplorePanel';
import { MapControls } from './components/MapControls';
import { NavHud } from './components/NavHud';
import { PlacePanel } from './components/PlacePanel';
import { SearchResults } from './components/SearchResults';
import { Sheet } from './components/Sheet';
import { StormTimeline } from './components/StormTimeline';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { useDashboard } from './useDashboard';
import { ViewProvider } from './ViewContext';

/** The signed-in app: a full-bleed 3D flood map with a search bar, panels and navigation. */
export function MapPage() {
  const dash = useDashboard();

  const { state, commands, sheet, viewport } = dash;
  const { view } = state;

  useEffect(() => {
    document.title = 'Chrok · Waterline';
  }, []);

  useEffect(() => {
    if (!document.documentElement.dataset.theme) {
      document.documentElement.dataset.theme = dash.theme.theme;
    }
    applyGlassLevel(dash.liquidGlass.level);
  }, [dash.theme.theme, dash.liquidGlass.level]);

  useEffect(() => {
    document.getElementById('pane')?.scrollTo(0, 0);
  }, [view, state.cur]);
  const searching = view === 'search';
  const navigating = view === 'nav';

  const appStyle = { ...viewport.cssVars, '--sheetH': `${sheet.sheetPx}px` } as CSSProperties;

  return (
    <ViewProvider value={dash.viewContext}>
      {/* The login page has its own stylesheet with clashing rules, so each page owns its CSS while mounted. */}
      <style>{[maplibreCss, tokensCss, baseCss, dashboardCss, responsiveCss].join('\n')}</style>
      <div className="app" id="app" ref={dash.appRef} style={appStyle} data-drawer={state.drawerOpen ? 'open' : 'closed'} data-view={view}>
        <div
          id="map"
          ref={dash.mapElementRef}
          role="application"
          aria-label="Interactive 3D map of Phnom Penh with flood hotspots, shelters, landmarks and routes. Drag to pan, right-drag or two-finger drag to tilt and rotate, pinch to zoom, tap a marker to open it."
        />
        <div id="stormTint" aria-hidden="true" style={{ opacity: STORM_TINT[state.T] }} />

        <TopBar
          state={state}
          topRef={dash.topRef}
          dirTopRef={dash.dirTopRef}
          searchRef={dash.searchRef}
          profileButtonRef={dash.profileButtonRef}
          accountOpen={dash.accountOpen}
          themePref={dash.theme.pref}
          mapStyle={dash.mapStyle.style}
          liquidGlassLevel={dash.liquidGlass.level}
          onBack={commands.back}
          onGoHome={commands.goHome}
          onSearchFocus={commands.searchFocused}
          onQueryChange={commands.setQuery}
          onToggleLanguage={commands.toggleLanguage}
          onSelectThemeMode={commands.setThemeMode}
          onSelectMapStyle={commands.setMapStyle}
          onChangeLiquidGlassLevel={commands.setLiquidGlassLevel}
          onToggleAccount={commands.toggleAccountMenu}
          onCloseAccount={() => commands.closeAccountMenu(false)}
          onLogout={commands.logout}
          onSelectMode={commands.selectMode}
          onEditDestination={commands.openDestinationSearch}
        />

        <SearchResults
          open={searching}
          query={state.query}
          purpose={state.searchPurpose}
          onOpen={state.searchPurpose === 'destination' ? commands.openDirections : commands.openPlace}
        />

        <MapControls
          state={state}
          wide={viewport.wide}
          hideFabs={sheet.hideFabs}
          mapFailed={dash.mapFailed}
          onToggleLayerPanel={commands.toggleLayerPanel}
          onToggleLayer={commands.toggleLayer}
          onResetCompass={commands.resetCompass}
          onLocate={commands.locate}
        />

        <StormTimeline
          hidden={searching || navigating || view === 'dir'}
          stow={sheet.stowStorm}
          view={view}
          onSelect={(step) => commands.selectStep(step, true)}
        />

        <Sheet
          hidden={searching || navigating}
          dragging={sheet.dragging}
          compact={sheet.isCompact}
          drawerOpen={state.drawerOpen}
          handleProps={sheet.handleProps}
          onToggleDrawer={commands.toggleDrawer}
        >
          {view === 'explore' && (
            <ExplorePanel
              category={state.cat}
              installAvailable={dash.installAvailable}
              onOpen={commands.openPlace}
              onFocusLocation={commands.focusLocation}
              onSelectCategory={commands.selectCategory}
              onInstall={commands.install}
            />
          )}
          {view === 'place' && state.cur && (
            <PlacePanel
              target={state.cur}
              saved={state.saved}
              alertsOn={state.alertsOn}
              starting={dash.startingNav}
              onDirections={() => commands.openDirections()}
              onStart={commands.startFromPlace}
              onSave={commands.toggleSaved}
              onAlert={commands.toggleAlert}
              onShare={commands.share}
              onSelectStep={(step) => commands.selectStep(step, false)}
              onSelectMode={commands.selectMode}
            />
          )}
          {view === 'dir' && state.R && (
            <DirectionsPanel
              route={state.R}
              selected={state.sel}
              loading={dash.routeLoading}
              onSelectRoute={commands.selectRoute}
              onSelectStep={(step) => commands.selectStep(step, false)}
              onStart={() => commands.startNavigation()}
            />
          )}
        </Sheet>

        <NavHud state={state} nav={dash.nav} tick={dash.navTick} onExit={commands.exitNavigation} onRecenter={commands.recenter} />
        {dash.locationPromptOpen && !searching && !navigating && (
          <div className="gps-prompt glass" role="dialog" aria-label={dash.viewContext.copy.gpsPromptTitle}>
            <div className="gps-prompt-ico" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3A8.994 8.994 0 0 0 13 3.06V1h-2v2.06A8.994 8.994 0 0 0 3.06 11H1v2h2.06A8.994 8.994 0 0 0 11 20.94V23h2v-2.06A8.994 8.994 0 0 0 20.94 13H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z" />
              </svg>
            </div>
            <div className="gps-prompt-body">
              <strong>{dash.viewContext.copy.gpsPromptTitle}</strong>
              <span>{dash.viewContext.copy.gpsPromptDesc}</span>
            </div>
            <div className="gps-prompt-actions">
              <button type="button" className="gps-btn-ghost" onClick={commands.dismissLocationPrompt}>
                {dash.viewContext.copy.gpsNotNow}
              </button>
              <button type="button" className="gps-btn-primary" onClick={commands.requestLiveLocation} disabled={dash.gpsStatus === 'requesting'}>
                {dash.gpsStatus === 'requesting' ? dash.viewContext.copy.gpsLocating : dash.viewContext.copy.gpsAllow}
              </button>
            </div>
          </div>
        )}
        <Toast message={dash.toast.message} hidden={dash.toast.hidden} visible={dash.toast.visible} />
      </div>
    </ViewProvider>
  );
}
