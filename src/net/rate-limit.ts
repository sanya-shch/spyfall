import type { Clock } from "./clock";

export interface TokenBucket {
  /** Returns `true` and spends a token, or `false` when the peer is too fast. */
  take(): boolean;
}

/** Classic token bucket: bursts up to `capacity`, refills `perSecond` tokens. */
export function createTokenBucket(
  clock: Clock,
  capacity: number,
  perSecond: number
): TokenBucket {
  let tokens = capacity;
  let last = clock.now();
  return {
    take() {
      const now = clock.now();
      tokens = Math.min(capacity, tokens + ((now - last) / 1000) * perSecond);
      last = now;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}
