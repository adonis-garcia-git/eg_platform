"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface ResizablePanelOptions {
  /** localStorage key the settled width is persisted under. */
  storageKey: string;
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  /**
   * Which edge the drag handle sits on. A right-edge handle grows the panel
   * as the pointer moves right; a left-edge handle grows it moving left.
   */
  side: "left" | "right";
}

interface ResizablePanel {
  width: number;
  dragging: boolean;
  /** Attach to the drag handle's onPointerDown. */
  onHandlePointerDown: (e: React.PointerEvent) => void;
  /** True once the persisted width has been restored (post-mount). */
  ready: boolean;
}

/**
 * Desktop drag-to-resize with a localStorage-persisted width. The width is
 * restored after mount (never during SSR) so server and first client render
 * agree — `ready` flips true once the stored value has been applied, letting
 * callers hold a width transition until then to avoid a restore flash.
 */
export function useResizablePanel({
  storageKey,
  defaultWidth,
  minWidth,
  maxWidth,
  side,
}: ResizablePanelOptions): ResizablePanel {
  const [width, setWidth] = useState(defaultWidth);
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);

  const clamp = useCallback(
    (n: number) => Math.min(maxWidth, Math.max(minWidth, n)),
    [minWidth, maxWidth]
  );

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey);
    if (saved !== null) {
      const n = Number(saved);
      if (Number.isFinite(n)) setWidth(clamp(n));
    }
    setReady(true);
  }, [storageKey, clamp]);

  const onHandlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      // Ignore anything but a primary-button drag.
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = width;
      let latest = startWidth;
      let frame: number | undefined;
      setDragging(true);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const onMove = (ev: PointerEvent) => {
        const delta = ev.clientX - startX;
        latest = clamp(side === "right" ? startWidth + delta : startWidth - delta);
        if (frame) cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => setWidth(latest));
      };
      const onUp = () => {
        setDragging(false);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        if (frame) cancelAnimationFrame(frame);
        setWidth(latest);
        window.localStorage.setItem(storageKey, String(Math.round(latest)));
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [width, clamp, side, storageKey]
  );

  return { width, dragging, onHandlePointerDown, ready };
}

/**
 * Thin vertical drag affordance for a resizable panel. A hairline hugs the
 * panel edge and lights up (primary token) on hover/drag; the hit area is
 * wider than the visible line so it's easy to grab. Desktop only — hidden
 * below lg where panels become drawers/sheets.
 *
 * `side` sets which edge the hairline aligns to. `className` overrides the
 * container position — straddle an outer edge (e.g. "-right-1.5") when the
 * parent doesn't clip, or hug an inner edge (e.g. "left-0") inside an
 * overflow-hidden panel.
 */
export function ResizeHandle({
  side,
  dragging,
  onPointerDown,
  ariaLabel,
  className,
}: {
  side: "left" | "right";
  dragging: boolean;
  onPointerDown: (e: React.PointerEvent) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      onPointerDown={onPointerDown}
      className={cn(
        "group/resize absolute inset-y-0 z-30 hidden w-3 cursor-col-resize touch-none lg:block",
        className ?? (side === "right" ? "-right-1.5" : "-left-1.5")
      )}
    >
      <div
        className={cn(
          "h-full w-px transition-colors duration-150",
          side === "right" ? "ml-auto" : "mr-auto",
          dragging
            ? "bg-primary"
            : "bg-transparent group-hover/resize:bg-primary/40"
        )}
      />
    </div>
  );
}
