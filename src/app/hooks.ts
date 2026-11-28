import { useEffect, useReducer, useSyncExternalStore } from "react";

import { type Timer, remainingMs } from "../core";
import type { Session, SessionSnapshot } from "../net";

/** Subscribes a component to a session (host or guest alike). */
export function useSession(session: Session): SessionSnapshot {
  return useSyncExternalStore(session.subscribe, session.getSnapshot);
}

/**
 * Remaining time of a timer on the host's clock. Re-renders while it runs and
 * stays still while paused, instead of ticking forever.
 */
export function useRemainingMs(
  timer: Timer,
  hostNow: () => number,
  tickMs = 250
): number {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const running = timer.status === "running";

  useEffect(() => {
    if (!running) return;
    const id = setInterval(tick, tickMs);
    return () => clearInterval(id);
  }, [running, tickMs]);

  return remainingMs(timer, hostNow());
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}
