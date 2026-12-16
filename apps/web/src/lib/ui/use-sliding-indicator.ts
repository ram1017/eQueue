"use client";

import { useEffect, useRef, useState } from "react";

export type IndicatorBox = { left: number; width: number };

/**
 * Where the active item of a row sits, so one pill can slide between items instead of each item lighting up.
 * Mark items with `data-key`; the row must be the items' offset parent (`relative`).
 * `null` until measured: render the plain active style meanwhile (server render, first paint).
 */
export function useSlidingIndicator<T extends HTMLElement>(activeKey: string) {
  const listRef = useRef<T>(null);
  const [box, setBox] = useState<IndicatorBox | null>(null);

  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>(`[data-key="${CSS.escape(activeKey)}"]`);
    if (!list || !active) return;
    // A new observer reports every observed element once straight away: that is the measurement for this key,
    // and it repeats whenever the row or the item resizes (fonts loading, rotating a phone).
    const observer = new ResizeObserver(() => setBox({ left: active.offsetLeft, width: active.offsetWidth }));
    observer.observe(list);
    observer.observe(active);
    return () => observer.disconnect();
  }, [activeKey]);

  return { listRef, box };
}
