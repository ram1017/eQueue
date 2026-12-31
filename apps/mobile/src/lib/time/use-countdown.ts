import { useCallback, useEffect, useState } from "react";
import { secondsLeft } from "./countdown";

/**
 * Counts down from `from` seconds to 0. `restart` starts it again. Measured against the clock, not by counting ticks:
 * the phone pauses timers while the person is in their mail app reading the code.
 */
export function useCountdown(from: number) {
  const [endsAt, setEndsAt] = useState(() => Date.now() + from * 1000);
  const [seconds, setSeconds] = useState(from);

  useEffect(() => {
    const timer = setInterval(() => {
      const left = secondsLeft(endsAt, Date.now());
      setSeconds(left);
      if (left === 0) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [endsAt]);

  const restart = useCallback(() => {
    setEndsAt(Date.now() + from * 1000);
    setSeconds(from);
  }, [from]);
  return { seconds, restart };
}
