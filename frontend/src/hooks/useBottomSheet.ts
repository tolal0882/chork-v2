import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { View } from '../types';

const nearestSnap = (height: number, snaps: number[]): number =>
  snaps.reduce((best, snap) => (Math.abs(snap - height) < Math.abs(best - height) ? snap : best));

interface SheetOptions {
  appRef: RefObject<HTMLElement | null>;
  wide: boolean;
  onToggleDrawer: () => void;
}

/**
 * Phone: a draggable bottom sheet with snap points.
 * Tablet/desktop: a left drawer; only the chevron / handle click matters there.
 */
export function useBottomSheet({ appRef, wide, onToggleDrawer }: SheetOptions) {
  const [sheetPx, setSheetPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const heightRef = useRef(0);
  const drag = useRef({ active: false, startY: 0, startHeight: 0 });

  const appHeight = () => appRef.current?.clientHeight || innerHeight;

  const snapPoints = useCallback(
    (view: View): number[] => {
      const height = appRef.current?.clientHeight ?? 0;
      const short = height < 520 && !wide;
      if (view === 'explore') return short ? [88, 110, Math.round(height * 0.82)] : [104, height * 0.46, height * 0.88];
      return view === 'dir' ? [height * 0.38, height * 0.72] : [height * 0.44, height * 0.8];
    },
    [appRef, wide],
  );

  const setHeight = useCallback(
    (requested: number) => {
      const px = Math.max(88, Math.min(appHeight() * 0.9, requested));
      heightRef.current = px;
      setSheetPx(px);
    },
    [appRef],
  );

  const height = appHeight();
  /* The wide layout is a vertical drawer: never hide the map controls or the
     forecast pill because of a stale phone height. */
  const isCompact = !wide && sheetPx > 0 && sheetPx <= 126;
  const hideFabs = !wide && sheetPx > height * 0.62;
  const stowStorm = !wide && sheetPx > height * 0.56;

  const handleProps = {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (wide || (event.target as HTMLElement).closest('button')) return;
      drag.current = { active: true, startY: event.clientY, startHeight: event.currentTarget.parentElement!.getBoundingClientRect().height };
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      if (drag.current.active) setHeight(drag.current.startHeight + (drag.current.startY - event.clientY));
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onClick(event: React.MouseEvent<HTMLElement>) {
      if (!wide || (event.target as HTMLElement).closest('button')) return;
      onToggleDrawer();
    },
  };

  /* Snap to the nearest point on release; a tap cycles to the next snap. */
  function finish(event: ReactPointerEvent<HTMLElement>) {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
    const snaps = snapPointsForDrag();
    const current = event.currentTarget.parentElement!.getBoundingClientRect().height;
    let target = nearestSnap(current, snaps);
    if (Math.abs(drag.current.startY - event.clientY) < 4) target = snaps[(snaps.indexOf(target) + 1) % snaps.length];
    setHeight(target);
  }

  const viewRef = useRef<View>('explore');
  function snapPointsForDrag() {
    return snapPoints(viewRef.current);
  }

  return {
    dragging,
    handleProps,
    hideFabs,
    isCompact,
    setHeight,
    sheetHeightRef: heightRef,
    sheetPx,
    snapPoints,
    stowStorm,
    trackView(view: View) {
      viewRef.current = view;
    },
  };
}
