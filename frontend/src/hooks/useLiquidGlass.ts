import { useCallback, useSyncExternalStore } from 'react';
import { getPreference, setPreference } from '../lib/platform/preferences';

export type GlassMode = 'on' | 'off';

/** Default is Liquid Glass ON; persists user preference in localStorage across sessions. */
export function effectiveGlass(): GlassMode {
  const value = document.documentElement.dataset.glass;
  if (value === 'on' || value === 'off') return value;
  const saved = getPreference('glass', 'on');
  return saved === 'off' ? 'off' : 'on';
}

function subscribe(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-glass'] });
  return () => observer.disconnect();
}

export function useLiquidGlass() {
  const mode = useSyncExternalStore(subscribe, effectiveGlass);
  const toggle = useCallback(() => {
    const next: GlassMode = effectiveGlass() === 'off' ? 'on' : 'off';
    setPreference('glass', next);
    document.documentElement.dataset.glass = next;
  }, []);
  return { enabled: mode !== 'off', toggle };
}
