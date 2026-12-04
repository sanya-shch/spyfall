import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { checkRoomInvariants } from "./invariants";
import { nameKey } from "./names";
import { applyAction } from "./reducer";
import { LIMITS } from "./rules";
import { LOCS, T0, deepFreeze, lobbyOf, pid } from "./testing";
import type { Action, RoomState } from "./types";

// Weighted so that rounds actually start, get accused, voted and finished.
const KINDS = [
  ...Array<"start">(3).fill("start"),
  ...Array<"accuse">(3).fill("accuse"),
  ...Array<"vote">(7).fill("vote"),
  ...Array<"guess">(2).fill("guess"),
  ...Array<"timeUp">(2).fill("timeUp"),
  "closeVote",
  ...Array<"join">(2).fill("join"),
  "leave",
  "kick",
  "settings",
  "abort",
] as const;

interface Step {
  kind: (typeof KINDS)[number];
  who: number;
  target: number;
  dt: number;
  n: number;
}

const step: fc.Arbitrary<Step> = fc.record({
  kind: fc.constantFrom(...KINDS),
  who: fc.nat({ max: 20 }),
  target: fc.nat({ max: 20 }),
  dt: fc.oneof(
    fc.integer({ min: 0, max: 5_000 }),
    fc.integer({ min: 0, max: 900_000 })
  ),
  n: fc.nat({ max: 99 }),
});

// Mostly well-formed actions from real players, plus the occasional stranger,
// so both the happy paths and the rejections are exercised.
function toAction(state: RoomState, s: Step, at: number): Action {
  const ids = state.players.map((p) => p.id);
  const pick = (i: number) =>
    s.n % 11 === 0
      ? pid(30 + (i % 3))
      : (ids[i % Math.max(1, ids.length)] ?? pid(0));
  const by = s.n % 5 === 0 ? state.hostId || pid(0) : pick(s.who);

  switch (s.kind) {
    case "join":
      return {
        type: "join",
        by: pid(10 + (s.who % 8)),
        at,
        name: `Name ${s.who % 8}`,
      };
    case "leave":
      return { type: "leave", by, at };
    case "kick":
      return {
        type: "kick",
        by: state.hostId || pid(0),
        at,
        target: pick(s.target),
      };
    case "settings":
      return {
        type: "updateSettings",
        by: state.hostId || pid(0),
        at,
        settings: {
          spyCount: s.n % 3 === 0 ? 2 : 1,
          roundMs: 60_000 + s.n * 10_000,
        },
      };
    case "start": {
      const locationList = LOCS.slice(0, 5 + (s.n % 10));
      return {
        type: "startRound",
        by: state.hostId || pid(0),
        at,
        deal: {
          spyIds: Array.from(
            { length: state.settings.spyCount },
            (_, i) => ids[(s.n + i) % Math.max(1, ids.length)] ?? pid(0)
          ),
          location:
            locationList[s.n % locationList.length] ??
            (LOCS[0] as (typeof LOCS)[number]),
          locationList,
        },
      };
    }
    case "accuse": {
      const spy =
        state.stage.phase === "playing"
          ? state.stage.round.spyIds[0]
          : undefined;
      return {
        type: "accuse",
        by,
        at,
        accusedId: spy && s.n % 2 === 0 ? spy : pick(s.target),
      };
    }
    case "vote": {
      // Usually a voter who still has to vote, so ballot boxes really fill up.
      let voter = by;
      if (state.stage.phase === "voting") {
        const { round, vote } = state.stage;
        const pending = round.participants.filter(
          (id) =>
            id !== vote.accusedId && !vote.ballots.some((b) => b.voterId === id)
        );
        voter = pending[s.who % Math.max(1, pending.length)] ?? by;
      }
      return {
        type: "castVote",
        by: voter,
        at,
        ballot: s.n % 6 === 0 ? "not_spy" : "spy",
      };
    }
    case "guess":
      return { type: "guessLocation", by, at, locationId: `loc-${s.n % 8}` };
    case "timeUp":
      return { type: "timeUp", by: state.hostId || pid(0), at };
    case "closeVote":
      return { type: "closeVote", by: state.hostId || pid(0), at };
    case "abort":
      return { type: "abortRound", by: state.hostId || pid(0), at };
    default:
      return s.kind satisfies never;
  }
}

function assertInvariants(prev: RoomState, next: RoomState) {
  // The runtime checker used for restored state agrees with these assertions.
  expect(checkRoomInvariants(next)).toBeNull();
  const ids = next.players.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBeLessThanOrEqual(LIMITS.maxPlayers);
  const keys = next.players.map((p) => nameKey(p.name));
  expect(new Set(keys).size).toBe(keys.length);
  if (ids.length > 0) expect(ids).toContain(next.hostId);
  else expect(next.hostId).toBe("");
  for (const id of next.banned) expect(ids).not.toContain(id);
  for (const p of next.players) expect(p.points).toBeGreaterThanOrEqual(0);
  // A player who stays never loses points (leavers take theirs with them).
  for (const p of next.players) {
    const before = prev.players.find((q) => q.id === p.id);
    if (before) expect(p.points).toBeGreaterThanOrEqual(before.points);
  }

  if (next.stage.phase === "lobby") return;

  const { round } = next.stage;
  expect(round.participants.length).toBeGreaterThanOrEqual(
    LIMITS.minPlayersToContinue
  );
  for (const id of round.participants) expect(ids).toContain(id);
  expect(round.spyIds.some((id) => round.participants.includes(id))).toBe(true);
  expect(round.locationList.map((l) => l.id)).toContain(round.location.id);
  expect(round.timer.status).toBe(
    next.stage.phase === "playing" ? "running" : "paused"
  );
  expect(next.lastRound).toBeNull();

  if (next.stage.phase === "voting") {
    const { vote } = next.stage;
    expect(round.participants).toContain(vote.accusedId);
    expect(round.participants).toContain(vote.accuserId);
    const voters = round.participants.filter((id) => id !== vote.accusedId);
    const cast = vote.ballots.map((b) => b.voterId);
    expect(new Set(cast).size).toBe(cast.length);
    for (const id of cast) expect(voters).toContain(id);
    // A complete ballot box must already have been resolved.
    expect(cast.length).toBeLessThan(voters.length);
    expect(vote.deadlineAt).toBeGreaterThan(round.startedAt);
  }
}

describe("reducer invariants (property based)", () => {
  it("hold for arbitrary action sequences and reach every game state", () => {
    const reached = new Set<string>();

    fc.assert(
      fc.property(
        fc.array(step, { minLength: 40, maxLength: 150 }),
        (steps) => {
          let state = deepFreeze(lobbyOf(5));
          let at = T0;
          for (const s of steps) {
            at += s.dt;
            const result = applyAction(state, toAction(state, s, at));
            if (!result.ok) continue;

            const next = deepFreeze(result.state);
            expect(next.rev).toBe(next === state ? state.rev : state.rev + 1);
            assertInvariants(state, next);
            expect(JSON.parse(JSON.stringify(next))).toEqual(next);

            reached.add(next.stage.phase);
            for (const event of result.events)
              reached.add(`event:${event.type}`);
            if (next.lastRound && next.lastRound !== state.lastRound) {
              reached.add(next.lastRound.end.kind);
            }
            state = next;
          }
        }
      ),
      { numRuns: 500, seed: 20260101 }
    );

    // Guards against a vacuous property: the generator must really play games.
    for (const expected of [
      "playing",
      "voting",
      "timeUp",
      "voteCaughtSpy",
      "voteWrongPerson",
      "spyGuessedRight",
      "spyGuessedWrong",
      "cancelled",
      "event:voteFailed",
    ]) {
      expect(
        reached.has(expected),
        `never reached ${expected}; reached: ${[...reached].join(", ")}`
      ).toBe(true);
    }
  });
});
