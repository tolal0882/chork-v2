import { useCallback, useSyncExternalStore } from 'react';
import type { ThemeName } from '../lib/map/constants';
import { getPreference, setPreference } from '../lib/platform/preferences';

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

/** An explicit data-theme or saved preference wins; otherwise defaults to light to match the liquid-glass map palette across all devices. */
export function effectiveTheme(): ThemeName {
  const value = document.documentElement.dataset.theme;
  if (value === 'light' || value === 'dark') return value;
  const saved = getPreference('theme', '');
  if (saved === 'light' || saved === 'dark') return saved;
  return 'light';
}

function subscribe(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  query?.addEventListener('change', listener);
  return () => {
    observer.disconnect();
    query?.removeEventListener('change', listener);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, effectiveTheme);
  const toggle = useCallback(() => {
    const next: ThemeName = effectiveTheme() === 'dark' ? 'light' : 'dark';
    setPreference('theme', next);
    document.documentElement.dataset.theme = next;
  }, []);
  return { theme, isDark: theme === 'dark', toggle };
}
