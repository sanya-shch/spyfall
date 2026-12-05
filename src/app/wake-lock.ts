import { useEffect } from "react";

// Keeps the screen on while a room is open: a round is mostly talking, so
// nobody touches the phone and it would otherwise lock mid-game.
export function useWakeLock(): void {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    const { wakeLock } = navigator;

    let sentinel: WakeLockSentinel | null = null;
    let requesting = false;
    let stopped = false;

    // The browser drops the lock whenever the tab is hidden, so ask again
    // each time it becomes visible.
    const acquire = async () => {
      if (stopped || requesting || sentinel) return;
      if (document.visibilityState !== "visible") return;
      requesting = true;
      try {
        const next = await wakeLock.request("screen");
        if (stopped) {
          void next.release();
          return;
        }
        sentinel = next;
        next.addEventListener("release", () => {
          if (sentinel === next) sentinel = null;
        });
      } catch {
        // Refused (e.g. battery saver): the screen just behaves as usual.
      } finally {
        requesting = false;
      }
    };

    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", acquire);
      void sentinel?.release();
    };
  }, []);
}
