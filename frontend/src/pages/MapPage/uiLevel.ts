import type { Level } from '../../lib/floodRisk';

/** Text colours for flood levels in the UI. Darker than the map's level colours so they read on white. */
export const UI_LEVEL_COLOR: Record<Level, string> = {
  safe: 'var(--ui-safe)',
  watch: 'var(--ui-watch)',
  avoid: 'var(--ui-danger)',
};
