import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { View } from '../types';

const nearestSnap = (height: number, snaps: number[]): number =>
  snaps.reduce((best, snap) => (Math.abs(snap - height) < Math.abs(best - height) ? snap : best));

interface SheetOptions {
  appRef: RefObject<HTMLElement | null>;
  wide: boolean;
  view: View;
  onToggleDrawer: () => void;
}

/**
 * Phone: a draggable bottom sheet with snap points.
 * Tablet/desktop: a left drawer; only the chevron / handle click matters there.
 */
export function useBottomSheet({ appRef, wide, view, onToggleDrawer }: SheetOptions) {
  const [sheetPx, setSheetPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const heightRef = useRef(0);
  const drag = useRef({ active: false, startY: 0, startHeight: 0 });

  const appHeight = () => appRef.current?.clientHeight || innerHeight;

  /** Measure the exact height of visible children inside #pane (never inflated by flex:1 blank space). */
  const measureContentHeight = (): number | null => {
    const sheetEl = document.getElementById('sheet');
    const handleEl = document.getElementById('handle');
    const paneEl = document.getElementById('pane');
    if (!sheetEl || !handleEl || !paneEl || sheetEl.dataset.compact === 'true') return null;

    const visible = (Array.from(paneEl.children) as HTMLElement[]).filter(
      (el) => !el.hidden && getComputedStyle(el).display !== 'none',
    );
    if (!visible.length) return null;

    const cs = getComputedStyle(paneEl);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const padBot = parseFloat(cs.paddingBottom) || 0;
    const gap = parseFloat(cs.rowGap || cs.gap) || 0;
    const childrenH = visible.reduce((sum, el) => sum + el.getBoundingClientRect().height, 0);
    const totalGaps = gap * Math.max(0, visible.length - 1);
    return Math.ceil(handleEl.getBoundingClientRect().height + padTop + childrenH + totalGaps + padBot + 4);
  };

  /** Measure the height from the top of #sheet down to right below the .acts row on Place view. */
  const measurePlaceHeaderHeight = (): number | null => {
    const sheetEl = document.getElementById('sheet');
    const actsEl = document.querySelector('#pane .acts') as HTMLElement | null;
    if (!sheetEl || !actsEl) return null;
    const sheetTop = sheetEl.getBoundingClientRect().top;
    const actsBottom = actsEl.getBoundingClientRect().bottom;
    const h = Math.ceil(actsBottom - sheetTop + 16);
    return h >= 140 ? h : null;
  };

  /** Never let the phone sheet overlap the top search/directions bar, and never stretch past its real content (zero blank space). */
  const maxAllowedHeight = useCallback(
    (includeContentCap: boolean): number => {
      const total = appHeight();
      const topEl = document.getElementById('top');
      const topBottom = topEl ? topEl.getBoundingClientRect().bottom : 80;
      const belowTop = Math.max(160, Math.floor(total - topBottom - 10));

      if (!includeContentCap) return belowTop;

      const contentH = measureContentHeight();
      if (contentH !== null && contentH > 88) return Math.min(belowTop, contentH);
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
        const low = short ? 84 : 92;
        const mid = Math.min(cap, short ? 110 : Math.round(height * 0.44));
        const high = Math.max(mid, cap);
        return [low, mid, high];
      }
      if (view === 'dir') {
        const low = Math.min(cap, Math.round(height * 0.36));
        return [low, Math.max(low, cap)];
      }
      // Place drawer: low snap stops cleanly right below Directions / Start / Save / Share
      const placeLow = measurePlaceHeaderHeight() ?? 194;
      const low = Math.min(cap, placeLow);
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
  const isLandscapeSidebar = !wide && height < 600 && (appRef.current?.clientWidth || innerWidth) > height;
  /* Compact mode only applies to the Explore bar on portrait phones; Place and
     Directions sheets must always render and measure their full content height. */
  const isCompact = !wide && !isLandscapeSidebar && view === 'explore' && sheetPx > 0 && sheetPx <= 116;
  const hideFabs = !wide && !isLandscapeSidebar && sheetPx > height * 0.62;
  const stowStorm = !wide && !isLandscapeSidebar && sheetPx > height * 0.56;

  const handleProps = {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (wide || isLandscapeSidebar || (event.target as HTMLElement).closest('button')) return;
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
      if ((!wide && !isLandscapeSidebar) || (event.target as HTMLElement).closest('button')) return;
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

  const viewRef = useRef<View>(view);
  viewRef.current = view;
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
