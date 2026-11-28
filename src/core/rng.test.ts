import { describe, expect, it } from "vitest";

import {
  createCryptoRng,
  createSeededRng,
  sample,
  shuffle,
  uniformInt,
} from "./rng";

describe("uniformInt", () => {
  it("rejects values from the biased top bucket and redraws", () => {
    // For n = 3: 2^32 % 3 = 1, so 0xFFFFFFFF is the single rejected value.
    const draws = [0xffff_ffff, 5];
    let calls = 0;
    const result = uniformInt(() => draws[calls++] as number, 3);
    expect(result).toBe(2);
    expect(calls).toBe(2);
  });

  it("rejects invalid bounds", () => {
    const next = () => 0;
    expect(() => uniformInt(next, 0)).toThrow(RangeError);
    expect(() => uniformInt(next, -1)).toThrow(RangeError);
    expect(() => uniformInt(next, 1.5)).toThrow(RangeError);
  });
});

describe("createSeededRng", () => {
  it("is deterministic for a given seed", () => {
    const a = createSeededRng(42);
    const b = createSeededRng(42);
    const seqA = Array.from({ length: 20 }, () => a.int(1000));
    const seqB = Array.from({ length: 20 }, () => b.int(1000));
    expect(seqA).toEqual(seqB);
  });

  it("differs between seeds", () => {
    const a = createSeededRng(1);
    const b = createSeededRng(2);
    const seqA = Array.from({ length: 20 }, () => a.int(1_000_000));
    const seqB = Array.from({ length: 20 }, () => b.int(1_000_000));
    expect(seqA).not.toEqual(seqB);
  });
});

describe("createCryptoRng", () => {
  it("stays within bounds", () => {
    const rng = createCryptoRng();
    for (let i = 0; i < 2000; i++) {
      const value = rng.int(7);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(7);
    }
  });

  it("uses the injected randomness source", () => {
    const rng = createCryptoRng({
      getRandomValues: ((array: Uint32Array) => {
        array[0] = 10;
        return array;
      }) as Crypto["getRandomValues"],
    });
    expect(rng.int(4)).toBe(2);
  });
});

describe("shuffle", () => {
  it("returns a permutation and leaves the input untouched", () => {
    const input = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);
    const out = shuffle(input, createSeededRng(7));
    expect([...out].sort()).toEqual([...input]);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("produces every permutation of three items about equally often", () => {
    const rng = createSeededRng(2024);
    const counts = new Map<string, number>();
    const runs = 30_000;
    for (let i = 0; i < runs; i++) {
      const key = shuffle([0, 1, 2], rng).join("");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(6);
    for (const count of counts.values()) {
      expect(Math.abs(count - runs / 6)).toBeLessThan((runs / 6) * 0.08);
    }
  });
});

describe("sample", () => {
  it("takes distinct items", () => {
    const out = sample([1, 2, 3, 4, 5], 3, createSeededRng(1));
    expect(out).toHaveLength(3);
    expect(new Set(out).size).toBe(3);
  });

  it("clamps the count", () => {
    expect(sample([1, 2], 10, createSeededRng(1))).toHaveLength(2);
    expect(sample([1, 2], -1, createSeededRng(1))).toEqual([]);
  });
});
