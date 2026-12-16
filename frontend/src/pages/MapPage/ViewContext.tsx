import { createContext, useContext } from 'react';
import type { Copy } from '../../i18n';
import type { Lang, PlaceRecord, Ref, RouteKind, RouteModel } from '../../types';

/** What every panel needs to know about the current language and forecast step. */
export interface ViewContextValue {
  lang: Lang;
  copy: Copy;
  step: number;
  mode: number;
  resolve: (ref: Ref) => PlaceRecord;
  nameOf: (record: PlaceRecord) => string;
  /** Distance from "home" to a record, formatted for the active language. */
  distance: (record: PlaceRecord) => string;
  formatMeters: (meters: number) => string;
  clock: (minutesFromNow: number) => string;
  eta: (route: RouteModel, kind: RouteKind, mode?: number) => number;
  maxWater: (route: RouteModel, kind: RouteKind) => number;
}

const ViewContext = createContext<ViewContextValue | null>(null);

export const ViewProvider = ViewContext.Provider;

export function useView(): ViewContextValue {
  const value = useContext(ViewContext);
  if (!value) throw new Error('useView must be used inside <ViewProvider>');
  return value;
}
