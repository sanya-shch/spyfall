export type Cancel = () => void;

/** Injected time source so timers and rate limits are testable. */
export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): Cancel;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout(fn, ms) {
    const id = globalThis.setTimeout(fn, ms);
    return () => globalThis.clearTimeout(id);
  },
};

export interface ManualClock extends Clock {
  /** Moves time forward, firing due timers in order (also ones they schedule). */
  advance(ms: number): void;
  readonly pending: number;
}

export function createManualClock(start = 1_000_000): ManualClock {
  let current = start;
  let nextId = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();

  const dueBefore = (limit: number) =>
    [...timers.entries()]
      .filter(([, t]) => t.at <= limit)
      .sort(([ia, a], [ib, b]) => a.at - b.at || ia - ib)[0];

  return {
    now: () => current,
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: current + Math.max(0, ms), fn });
      return () => void timers.delete(id);
    },
    advance(ms) {
      const target = current + ms;
      for (let due = dueBefore(target); due; due = dueBefore(target)) {
        const [id, timer] = due;
        timers.delete(id);
        current = Math.max(current, timer.at);
        timer.fn();
      }
      current = target;
    },
    get pending() {
      return timers.size;
    },
  };
}
