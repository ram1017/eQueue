"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** A value that shows for a moment, then clears itself: "✓ Queue opened" on a button after it worked. */
export function useFlash<T>(ms = 1600): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const flash = useCallback(
    (next: T) => {
      if (timer.current) clearTimeout(timer.current);
      setValue(next);
      timer.current = setTimeout(() => setValue(null), ms);
    },
    [ms],
  );

  return [value, flash];
}
