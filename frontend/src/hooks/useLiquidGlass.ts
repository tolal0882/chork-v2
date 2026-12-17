import { useCallback, useSyncExternalStore } from 'react';
import { getPreference, setPreference } from '../lib/platform/preferences';

export type GlassMode = 'on' | 'off';

/** Default Liquid Glass OFF on Android phones/tablets, and ON for iOS, iPadOS, macOS, and Windows. */
export function defaultGlassForPlatform(): GlassMode {
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    return 'off';
  }
  return 'on';
}

/** Explicit data-glass or saved user preference wins; otherwise uses OS default (Android: off, iOS/iPadOS/macOS/Windows: on). */
export function effectiveGlass(): GlassMode {
  const value = document.documentElement.dataset.glass;
  if (value === 'on' || value === 'off') return value;
  const saved = getPreference('glass', '');
  if (saved === 'on' || saved === 'off') return saved;
  return defaultGlassForPlatform();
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
