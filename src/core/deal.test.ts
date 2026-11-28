import { describe, expect, it } from "vitest";

import { createDeal } from "./deal";
import { createSeededRng } from "./rng";
import { LOCS, pid } from "./testing";

const players = [0, 1, 2, 3, 4].map(pid);

describe("createDeal", () => {
  it("picks distinct spies from the players", () => {
    for (let seed = 0; seed < 200; seed++) {
      const deal = createDeal({
        playerIds: players,
        spyCount: 2,
        pool: LOCS,
        rng: createSeededRng(seed),
      });
      expect(new Set(deal.spyIds).size).toBe(2);
      for (const id of deal.spyIds) expect(players).toContain(id);
    }
  });

  it("draws a location list of the requested size containing the location", () => {
    const deal = createDeal({
      playerIds: players,
      spyCount: 1,
      pool: LOCS,
      rng: createSeededRng(3),
      listSize: 12,
    });
    expect(deal.locationList).toHaveLength(12);
    expect(new Set(deal.locationList.map((l) => l.id)).size).toBe(12);
    expect(deal.locationList.map((l) => l.id)).toContain(deal.location.id);
  });

  it("defaults to 30 locations and shrinks to a small pool", () => {
    const big = createDeal({
      playerIds: players,
      spyCount: 1,
      pool: LOCS,
      rng: createSeededRng(1),
    });
    expect(big.locationList).toHaveLength(30);

    const small = createDeal({
      playerIds: players,
      spyCount: 1,
      pool: LOCS.slice(0, 4),
      rng: createSeededRng(1),
    });
    expect(small.locationList).toHaveLength(4);
  });

  it("is deterministic for a seed and strips extra location fields", () => {
    const pool = LOCS.map((l) => ({ ...l, img: `${l.id}.png` }));
    const make = () =>
      createDeal({
        playerIds: players,
        spyCount: 1,
        pool,
        rng: createSeededRng(77),
      });
    expect(make()).toEqual(make());
    expect(Object.keys(make().location).sort()).toEqual(["id", "title"]);
  });

  it("every player is eventually a spy and every list location a secret", () => {
    const spies = new Set<string>();
    const places = new Set<string>();
    const rng = createSeededRng(5);
    for (let i = 0; i < 400; i++) {
      const deal = createDeal({
        playerIds: players,
        spyCount: 1,
        pool: LOCS.slice(0, 5),
        rng,
      });
      spies.add(deal.spyIds[0] as string);
      places.add(deal.location.id);
    }
    expect(spies.size).toBe(players.length);
    expect(places.size).toBe(5);
  });

  it("throws on impossible input", () => {
    const base = { playerIds: players, pool: LOCS, rng: createSeededRng(1) };
    expect(() => createDeal({ ...base, spyCount: 0 })).toThrow(RangeError);
    expect(() => createDeal({ ...base, spyCount: 6 })).toThrow(RangeError);
    expect(() => createDeal({ ...base, spyCount: 1, pool: [] })).toThrow(
      RangeError
    );
  });
});
