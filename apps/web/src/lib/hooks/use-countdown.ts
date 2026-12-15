"use client";

import { useCallback, useEffect, useState } from "react";

/** Counts down once per second from `from` to 0. `restart` starts it again. */
export function useCountdown(from: number) {
  const [seconds, setSeconds] = useState(from);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  const restart = useCallback(() => setSeconds(from), [from]);
  return { seconds, restart };
}
