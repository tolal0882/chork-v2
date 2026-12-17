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

  /** Never let the phone sheet overlap the top search bar / category chips, and never stretch past its real content (no blank space). */
  const maxAllowedHeight = useCallback(
    (includeContentCap: boolean): number => {
      const total = appHeight();
      const topEl = document.getElementById('top');
      const topBottom = topEl ? topEl.getBoundingClientRect().bottom : 120;
      const belowTop = Math.max(180, Math.floor(total - topBottom - 10));

      if (!includeContentCap) return belowTop;

      const sheetEl = document.getElementById('sheet');
      const handleEl = document.getElementById('handle');
      const paneEl = document.getElementById('pane');
      if (sheetEl && handleEl && paneEl && sheetEl.dataset.compact !== 'true') {
        const contentH = Math.ceil(handleEl.offsetHeight + paneEl.scrollHeight + 4);
        if (contentH > 120) return Math.min(belowTop, contentH);
      }
      return belowTop;
    },
    [appRef],
  );

  const snapPoints = useCallback(
    (view: View): number[] => {
      const height = appRef.current?.clientHeight ?? 0;
      const short = height < 520 && !wide;
      const cap = maxAllowedHeight(true);
      if (view === 'explore') {
        const low = short ? 88 : 104;
        const mid = Math.min(cap, short ? 110 : Math.round(height * 0.44));
        const high = Math.max(mid, cap);
        return [low, mid, high];
      }
      if (view === 'dir') {
        const low = Math.min(cap, Math.round(height * 0.36));
        return [low, Math.max(low, cap)];
      }
      // Pin / Place drawer: cap cleanly right where the content ends (zero blank space)
      const low = Math.min(cap, Math.round(height * 0.36));
      return [low, Math.max(low, cap)];
    },
    [appRef, wide, maxAllowedHeight],
  );

  const setHeight = useCallback(
    (requested: number) => {
      const cap = maxAllowedHeight(true);
      const px = Math.max(88, Math.min(cap, requested));
      heightRef.current = px;
      setSheetPx(px);
    },
    [maxAllowedHeight],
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
