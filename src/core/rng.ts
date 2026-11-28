/** Source of uniform random integers. Inject it so tests can be deterministic. */
export interface Rng {
  /** Uniform integer in `[0, maxExclusive)`. */
  int(maxExclusive: number): number;
}

const UINT32_RANGE = 0x1_0000_0000;

/**
 * Unbiased integer in `[0, maxExclusive)` from a uint32 source.
 * Plain `value % n` favours small results whenever `n` does not divide 2^32,
 * so values from the incomplete top bucket are rejected and redrawn.
 */
export function uniformInt(next32: () => number, maxExclusive: number): number {
  if (
    !Number.isInteger(maxExclusive) ||
    maxExclusive < 1 ||
    maxExclusive > UINT32_RANGE
  ) {
    throw new RangeError(`maxExclusive out of range: ${maxExclusive}`);
  }
  const limit = UINT32_RANGE - (UINT32_RANGE % maxExclusive);
  for (;;) {
    const value = next32();
    if (value < limit) return value % maxExclusive;
  }
}

/** Cryptographically strong RNG: use it for dealing roles and locations. */
export function createCryptoRng(
  source: Pick<Crypto, "getRandomValues"> = globalThis.crypto
): Rng {
  const buffer = new Uint32Array(1);
  const next32 = () => {
    source.getRandomValues(buffer);
    return buffer[0] ?? 0;
  };
  return { int: (maxExclusive) => uniformInt(next32, maxExclusive) };
}

/** Deterministic RNG (mulberry32) for tests and replays. Not for production. */
export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  const next32 = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return { int: (maxExclusive) => uniformInt(next32, maxExclusive) };
}

/** Fisher–Yates. Returns a new array and leaves the input untouched. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const a = out[i] as T;
    out[i] = out[j] as T;
    out[j] = a;
  }
  return out;
}

export function sample<T>(items: readonly T[], count: number, rng: Rng): T[] {
  return shuffle(items, rng).slice(0, Math.max(0, count));
}
