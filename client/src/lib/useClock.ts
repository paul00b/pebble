import { useEffect, useState } from "react";

// How far this device's clock is from the server's. Each snapshot gives one
// sample, always a little low (it spent time on the wire), so the highest one
// is the most accurate.
let offset: number | null = null;

export function syncClock(serverTime: number | undefined) {
  if (typeof serverTime !== "number") return;
  const sample = serverTime - Date.now();
  // A big drop means the device clock itself was changed: start over.
  if (offset === null || sample > offset || offset - sample > 5000) offset = sample;
}

/** Now, in server time. Use this against any `deadline`, never Date.now(). */
export const serverNow = () => Date.now() + (offset ?? 0);

/**
 * A ticking clock for animating countdowns toward a server `deadline`.
 * Returns the current server time, refreshed every `everyMs`.
 */
export function useClock(everyMs = 100): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** Seconds and 0-1 fraction remaining between start and deadline. */
export function remaining(now: number, start: number, deadline: number) {
  const total = Math.max(1, deadline - start);
  const left = Math.max(0, deadline - now);
  return { seconds: left / 1000, fraction: Math.min(1, left / total) };
}
