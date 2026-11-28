import { describe, expect, it } from "vitest";

import { createManualClock } from "./clock";
import { createClockSync } from "./clock-sync";
import { createTokenBucket } from "./rate-limit";

describe("manual clock", () => {
  it("fires due timers in order, including ones scheduled while firing", () => {
    const clock = createManualClock(0);
    const fired: string[] = [];
    clock.setTimeout(() => fired.push("b"), 20);
    clock.setTimeout(() => {
      fired.push("a");
      clock.setTimeout(() => fired.push("a2"), 5);
    }, 10);
    clock.advance(9);
    expect(fired).toEqual([]);
    clock.advance(100);
    expect(fired).toEqual(["a", "a2", "b"]);
    expect(clock.now()).toBe(109);
    expect(clock.pending).toBe(0);
  });

  it("does not fire cancelled timers", () => {
    const clock = createManualClock(0);
    let fired = false;
    const cancel = clock.setTimeout(() => (fired = true), 5);
    cancel();
    clock.advance(10);
    expect(fired).toBe(false);
  });
});

describe("token bucket", () => {
  it("allows a burst, then refills at the sustained rate", () => {
    const clock = createManualClock(0);
    const bucket = createTokenBucket(clock, 3, 2);
    expect([bucket.take(), bucket.take(), bucket.take()]).toEqual([
      true,
      true,
      true,
    ]);
    expect(bucket.take()).toBe(false);
    clock.advance(500); // +1 token
    expect(bucket.take()).toBe(true);
    expect(bucket.take()).toBe(false);
    clock.advance(60_000); // never exceeds capacity
    expect([
      bucket.take(),
      bucket.take(),
      bucket.take(),
      bucket.take(),
    ]).toEqual([true, true, true, false]);
  });
});

describe("clock sync", () => {
  it("is neutral without samples", () => {
    expect(createClockSync().hostNow(1000)).toBe(1000);
  });

  it("derives the offset from the round trip midpoint", () => {
    const sync = createClockSync();
    // Sent at 100, received at 140 (rtt 40); host stamped 5_000 at the midpoint.
    sync.addSample(100, 140, 5_000);
    expect(sync.offset()).toBe(5_000 - 120);
    expect(sync.hostNow(200)).toBe(200 + 4_880);
  });

  it("prefers the sample with the smallest round trip", () => {
    const sync = createClockSync();
    sync.addSample(0, 400, 1_000); // slow, noisy
    sync.addSample(1_000, 1_010, 1_105); // fast: offset 100
    sync.addSample(2_000, 2_300, 2_900); // slow again
    expect(sync.offset()).toBe(100);
  });

  it("uses a rough one-way estimate only until a real sample exists", () => {
    const sync = createClockSync();
    sync.addRough(10_000, 4_000);
    expect(sync.offset()).toBe(6_000);
    sync.addSample(0, 10, 505);
    expect(sync.offset()).toBe(500);
    sync.addRough(99_999, 0);
    expect(sync.offset()).toBe(500);
  });

  it("ignores impossible samples and keeps a bounded window", () => {
    const sync = createClockSync(2);
    sync.addSample(10, 5, 100); // negative rtt
    expect(sync.offset()).toBe(0);
    sync.addSample(0, 2, 11); // offset 10, rtt 2
    sync.addSample(0, 50, 100);
    sync.addSample(0, 60, 100); // pushes the best sample out of the window
    expect(sync.offset()).toBe(100 - 25);
  });
});
