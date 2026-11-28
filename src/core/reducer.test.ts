import { describe, expect, it } from "vitest";

import { applyAction, createRoom, remainingMs } from "./reducer";
import {
  LOCS,
  T0,
  dealOf,
  deepFreeze,
  expectError,
  expectOk,
  lobbyOf,
  pid,
  playingOf,
  run,
} from "./testing";
import type { Action, RoomState } from "./types";

const ROUND = 600_000;

const phaseOf = (state: RoomState) => state.stage.phase;
const points = (state: RoomState) =>
  Object.fromEntries(state.players.map((p) => [p.id, p.points]));
const round = (state: RoomState) => {
  if (state.stage.phase === "lobby") throw new Error("no round");
  return state.stage.round;
};
const vote = (state: RoomState) => {
  if (state.stage.phase !== "voting") throw new Error("no vote");
  return state.stage.vote;
};

const accuse = (by: number, target: number, at = T0 + 1_000): Action => ({
  type: "accuse",
  by: pid(by),
  at,
  accusedId: pid(target),
});
const castVote = (
  by: number,
  ballot: "spy" | "not_spy",
  at = T0 + 2_000
): Action => ({ type: "castVote", by: pid(by), at, ballot });

describe("createRoom", () => {
  const valid = { code: "ABCDEF", hostId: pid(0), hostName: "Host" };

  it("creates a lobby with the host as the only player", () => {
    const { state } = expectOk(createRoom(valid));
    expect(state.hostId).toBe(pid(0));
    expect(state.players).toEqual([{ id: pid(0), name: "Host", points: 0 }]);
    expect(state.stage).toEqual({ phase: "lobby" });
    expect(state.rev).toBe(0);
    expect(state.settings).toEqual({ spyCount: 1, roundMs: ROUND });
  });

  it("validates code, host id, name and settings", () => {
    expect(expectError(createRoom({ ...valid, code: "nope" }))).toBe(
      "invalidRoom"
    );
    expect(expectError(createRoom({ ...valid, hostId: "__proto__" }))).toBe(
      "invalidPlayerId"
    );
    expect(expectError(createRoom({ ...valid, hostName: " " }))).toBe(
      "invalidName"
    );
    expect(
      expectError(createRoom({ ...valid, settings: { roundMs: 1 } }))
    ).toBe("invalidSettings");
  });
});

describe("join", () => {
  it("adds a player with sanitised name and zero points", () => {
    const state = run(lobbyOf(1), {
      type: "join",
      by: pid(1),
      at: T0,
      name: "  Ann\u202E  ",
    });
    expect(state.players[1]).toEqual({ id: pid(1), name: "Ann", points: 0 });
    expect(state.hostId).toBe(pid(0));
    expect(state.rev).toBe(1);
  });

  it("is idempotent for an existing player", () => {
    const state = lobbyOf(2);
    const result = expectOk(
      applyAction(state, { type: "join", by: pid(1), at: T0, name: "Other" })
    );
    expect(result.state).toBe(state);
    expect(result.events).toEqual([]);
  });

  it("rejects bad ids, names and duplicates", () => {
    const state = lobbyOf(2);
    const join = (by: string, name: string) =>
      expectError(applyAction(state, { type: "join", by, at: T0, name }));
    expect(join("__proto__", "X")).toBe("invalidPlayerId");
    expect(join(pid(5), "")).toBe("invalidName");
    expect(join(pid(5), "PLAYER 1")).toBe("nameTaken");
  });

  it("rejects banned players and a full room", () => {
    const kicked = run(lobbyOf(3), {
      type: "kick",
      by: pid(0),
      at: T0,
      target: pid(2),
    });
    expect(
      expectError(
        applyAction(kicked, { type: "join", by: pid(2), at: T0, name: "Back" })
      )
    ).toBe("banned");

    const full = lobbyOf(12);
    expect(
      expectError(
        applyAction(full, { type: "join", by: pid(20), at: T0, name: "Late" })
      )
    ).toBe("roomFull");
  });
});

describe("kick, leave and settings", () => {
  it("only the host can kick, and not themselves", () => {
    const state = lobbyOf(3);
    expect(
      expectError(
        applyAction(state, { type: "kick", by: pid(1), at: T0, target: pid(2) })
      )
    ).toBe("notHost");
    expect(
      expectError(
        applyAction(state, { type: "kick", by: pid(0), at: T0, target: pid(0) })
      )
    ).toBe("invalidTarget");
    expect(
      expectError(
        applyAction(state, { type: "kick", by: pid(0), at: T0, target: pid(9) })
      )
    ).toBe("invalidTarget");
  });

  it("promotes the next player when the host leaves", () => {
    const { state, events } = expectOk(
      applyAction(lobbyOf(3), { type: "leave", by: pid(0), at: T0 })
    );
    expect(state.hostId).toBe(pid(1));
    expect(events).toContainEqual({ type: "hostChanged", hostId: pid(1) });
  });

  it("reports an empty room when the last player leaves", () => {
    const { state, events } = expectOk(
      applyAction(lobbyOf(1), { type: "leave", by: pid(0), at: T0 })
    );
    expect(state.players).toEqual([]);
    expect(state.hostId).toBe("");
    expect(events).toContainEqual({ type: "roomEmpty" });
  });

  it("lets only the host change settings, only in the lobby, within bounds", () => {
    const state = lobbyOf(3);
    const update = (by: number, settings: object) =>
      applyAction(state, {
        type: "updateSettings",
        by: pid(by),
        at: T0,
        settings,
      });
    expect(
      expectOk(update(0, { spyCount: 2, roundMs: 300_000 })).state.settings
    ).toEqual({ spyCount: 2, roundMs: 300_000 });
    expect(expectError(update(1, { spyCount: 2 }))).toBe("notHost");
    expect(expectError(update(0, { spyCount: 3 }))).toBe("invalidSettings");
    expect(expectError(update(0, { roundMs: 59_999 }))).toBe("invalidSettings");
    expect(expectError(update(0, { roundMs: 1.5 * 60_000 + 0.5 }))).toBe(
      "invalidSettings"
    );
    expect(
      expectError(
        applyAction(playingOf(3), {
          type: "updateSettings",
          by: pid(0),
          at: T0,
          settings: { spyCount: 1 },
        })
      )
    ).toBe("wrongPhase");
  });
});

describe("startRound", () => {
  const start = (state: RoomState, by = 0, deal = dealOf([pid(1)])) =>
    applyAction(state, { type: "startRound", by: pid(by), at: T0, deal });

  it("starts a running round for everyone present", () => {
    const state = expectOk(start(lobbyOf(3))).state;
    expect(phaseOf(state)).toBe("playing");
    expect(round(state).participants).toEqual([pid(0), pid(1), pid(2)]);
    expect(round(state).timer).toEqual({
      status: "running",
      deadlineAt: T0 + ROUND,
    });
    expect(state.lastRound).toBeNull();
  });

  it("requires the host, the lobby and enough players", () => {
    expect(expectError(start(lobbyOf(3), 1))).toBe("notHost");
    expect(expectError(start(lobbyOf(2)))).toBe("notEnoughPlayers");
    expect(expectError(start(playingOf(3)))).toBe("wrongPhase");
  });

  it("needs five players for two spies", () => {
    const two = { spyCount: 2 as const };
    const deal = dealOf([pid(1), pid(2)]);
    expect(expectError(start(lobbyOf(4, two), 0, deal))).toBe(
      "notEnoughPlayers"
    );
    expect(phaseOf(expectOk(start(lobbyOf(5, two), 0, deal)).state)).toBe(
      "playing"
    );
  });

  it("rejects inconsistent deals", () => {
    const state = lobbyOf(4);
    const list = LOCS.slice(0, 3);
    const base = dealOf([pid(1)]);
    const bad = [
      { ...base, spyIds: [pid(9)] },
      { ...base, spyIds: [] },
      { ...base, spyIds: [pid(1), pid(2)] },
      { ...base, location: LOCS[20] as (typeof LOCS)[number] },
      { ...base, locationList: [] },
      { ...base, locationList: [...list, list[0] as (typeof LOCS)[number]] },
    ];
    for (const deal of bad) {
      expect(expectError(start(state, 0, deal))).toBe("invalidDeal");
    }
  });

  it("keeps late joiners out of the running round", () => {
    const state = run(playingOf(3), {
      type: "join",
      by: pid(7),
      at: T0 + 5,
      name: "Late",
    });
    expect(state.players).toHaveLength(4);
    expect(round(state).participants).not.toContain(pid(7));
    expect(expectError(applyAction(state, accuse(7, 0)))).toBe(
      "notParticipant"
    );
  });
});

describe("accuse and voting", () => {
  it("pauses the clock and opens a vote", () => {
    const state = run(playingOf(4), accuse(0, 2));
    expect(phaseOf(state)).toBe("voting");
    expect(round(state).timer).toEqual({
      status: "paused",
      remainingMs: ROUND - 1_000,
    });
    expect(vote(state)).toEqual({
      accusedId: pid(2),
      accuserId: pid(0),
      ballots: [],
      deadlineAt: T0 + 1_000 + 60_000,
    });
  });

  it("rejects bad accusations", () => {
    const state = playingOf(4);
    expect(expectError(applyAction(state, accuse(0, 0)))).toBe("invalidTarget");
    expect(expectError(applyAction(state, accuse(0, 9)))).toBe("invalidTarget");
    expect(expectError(applyAction(state, accuse(9, 0)))).toBe("notAPlayer");
    expect(expectError(applyAction(state, accuse(0, 1, T0 + ROUND)))).toBe(
      "timeExpired"
    );
    expect(expectError(applyAction(lobbyOf(4), accuse(0, 1)))).toBe(
      "wrongPhase"
    );
  });

  it("a unanimous vote on the spy scores the round", () => {
    const state = run(
      playingOf(4, [pid(1)]),
      accuse(0, 1),
      castVote(0, "spy"),
      castVote(2, "spy"),
      castVote(3, "spy")
    );
    expect(phaseOf(state)).toBe("lobby");
    expect(points(state)).toEqual({
      [pid(0)]: 2,
      [pid(1)]: 0,
      [pid(2)]: 1,
      [pid(3)]: 1,
    });
    expect(state.lastRound?.end.kind).toBe("voteCaughtSpy");
    expect(state.lastRound?.spyIds).toEqual([pid(1)]);
    expect(state.lastRound?.location.id).toBe("loc-0");
  });

  it("a unanimous vote on a civilian rewards the spy", () => {
    const state = run(
      playingOf(4, [pid(1)]),
      accuse(0, 2),
      castVote(0, "spy"),
      castVote(1, "spy"),
      castVote(3, "spy")
    );
    expect(points(state)).toEqual({
      [pid(0)]: 0,
      [pid(1)]: 4,
      [pid(2)]: 0,
      [pid(3)]: 0,
    });
    expect(state.lastRound?.end.kind).toBe("voteWrongPerson");
  });

  it("a split vote fails and resumes the clock with the remaining time", () => {
    const afterVote = run(
      playingOf(4),
      accuse(0, 1, T0 + 1_000),
      castVote(0, "spy", T0 + 20_000),
      castVote(2, "not_spy", T0 + 25_000),
      castVote(3, "spy", T0 + 31_000)
    );
    expect(phaseOf(afterVote)).toBe("playing");
    expect(round(afterVote).timer).toEqual({
      status: "running",
      deadlineAt: T0 + 31_000 + (ROUND - 1_000),
    });
    expect(points(afterVote)[pid(0)]).toBe(0);
  });

  it("waits for every voter, whichever of them votes last", () => {
    // Accuse player 2 in a 5-player round: voters are 0, 1, 3 and 4.
    const voters = [0, 1, 3, 4];
    for (const last of voters) {
      const others = voters.filter((v) => v !== last);
      const waiting = run(
        playingOf(5),
        accuse(0, 2),
        ...others.map((v) => castVote(v, "spy"))
      );
      expect(phaseOf(waiting), `still waiting for ${last}`).toBe("voting");

      // The straggler can still sink an otherwise unanimous vote.
      const failed = run(waiting, castVote(last, "not_spy"));
      expect(phaseOf(failed)).toBe("playing");
      const settled = run(waiting, castVote(last, "spy"));
      expect(phaseOf(settled)).toBe("lobby");
    }
  });

  it("emits voteFailed so the UI can tell everyone", () => {
    const state = run(playingOf(3), accuse(0, 1), castVote(0, "not_spy"));
    const { events } = expectOk(applyAction(state, castVote(2, "spy")));
    expect(events.map((e) => e.type)).toEqual(["voteFailed"]);
  });

  it("rejects ballots from the accused, spectators and repeat voters", () => {
    const state = run(playingOf(4), accuse(0, 1), castVote(0, "spy"));
    expect(expectError(applyAction(state, castVote(1, "spy")))).toBe(
      "accusedCannotVote"
    );
    expect(expectError(applyAction(state, castVote(0, "not_spy")))).toBe(
      "alreadyVoted"
    );
    expect(expectError(applyAction(state, castVote(9, "spy")))).toBe(
      "notAPlayer"
    );
    expect(expectError(applyAction(playingOf(4), castVote(0, "spy")))).toBe(
      "wrongPhase"
    );
    const late = run(state, {
      type: "join",
      by: pid(8),
      at: T0,
      name: "Late one",
    });
    expect(expectError(applyAction(late, castVote(8, "spy")))).toBe(
      "notParticipant"
    );
  });

  it("an accuser who is a spy gets no accuser bonus", () => {
    const state = run(
      playingOf(5, [pid(0), pid(1)], { spyCount: 2 }),
      accuse(0, 1),
      castVote(0, "spy"),
      castVote(2, "spy"),
      castVote(3, "spy"),
      castVote(4, "spy")
    );
    expect(points(state)).toEqual({
      [pid(0)]: 0,
      [pid(1)]: 0,
      [pid(2)]: 1,
      [pid(3)]: 1,
      [pid(4)]: 1,
    });
  });
});

describe("guessLocation", () => {
  const guess = (by: number, locationId: string, at = T0 + 3_000): Action => ({
    type: "guessLocation",
    by: pid(by),
    at,
    locationId,
  });

  it("a right guess gives the spy four points", () => {
    const state = run(playingOf(4), guess(1, "loc-0"));
    expect(points(state)).toEqual({
      [pid(0)]: 0,
      [pid(1)]: 4,
      [pid(2)]: 0,
      [pid(3)]: 0,
    });
    expect(state.lastRound?.end).toEqual({
      kind: "spyGuessedRight",
      spyId: pid(1),
      locationId: "loc-0",
    });
  });

  it("a wrong guess gives each civilian a point, never a second spy", () => {
    const state = run(
      playingOf(5, [pid(1), pid(2)], { spyCount: 2 }),
      guess(1, "loc-3")
    );
    expect(points(state)).toEqual({
      [pid(0)]: 1,
      [pid(1)]: 0,
      [pid(2)]: 0,
      [pid(3)]: 1,
      [pid(4)]: 1,
    });
  });

  it("is only for spies, known locations and a live round", () => {
    const state = playingOf(4);
    expect(expectError(applyAction(state, guess(0, "loc-0")))).toBe("notSpy");
    expect(expectError(applyAction(state, guess(1, "loc-99")))).toBe(
      "unknownLocation"
    );
    expect(expectError(applyAction(state, guess(1, "loc-0", T0 + ROUND)))).toBe(
      "timeExpired"
    );
    expect(
      expectError(applyAction(run(state, accuse(0, 2)), guess(1, "loc-0")))
    ).toBe("wrongPhase");
  });
});

describe("timeUp and abortRound", () => {
  const timeUp = (by: number, at: number): Action => ({
    type: "timeUp",
    by: pid(by),
    at,
  });

  it("rewards every spy when the clock runs out", () => {
    const state = run(
      playingOf(5, [pid(1), pid(2)], { spyCount: 2 }),
      timeUp(0, T0 + ROUND)
    );
    expect(points(state)).toEqual({
      [pid(0)]: 0,
      [pid(1)]: 2,
      [pid(2)]: 2,
      [pid(3)]: 0,
      [pid(4)]: 0,
    });
    expect(state.lastRound?.end).toEqual({ kind: "timeUp" });
  });

  it("is rejected early, from non-hosts and while paused", () => {
    const state = playingOf(4);
    expect(expectError(applyAction(state, timeUp(0, T0 + ROUND - 1)))).toBe(
      "timeNotExpired"
    );
    expect(expectError(applyAction(state, timeUp(1, T0 + ROUND)))).toBe(
      "notHost"
    );
    expect(
      expectError(
        applyAction(run(state, accuse(0, 2)), timeUp(0, T0 + 10 * ROUND))
      )
    ).toBe("wrongPhase");
  });

  it("the host can abort a round without anyone scoring", () => {
    const state = run(playingOf(4), accuse(0, 2), {
      type: "abortRound",
      by: pid(0),
      at: T0 + 9_000,
    });
    expect(phaseOf(state)).toBe("lobby");
    expect(Object.values(points(state)).every((p) => p === 0)).toBe(true);
    expect(state.lastRound?.end).toEqual({
      kind: "cancelled",
      reason: "hostAborted",
    });
  });

  it("only the host can abort, and only a running round", () => {
    expect(
      expectError(
        applyAction(playingOf(4), { type: "abortRound", by: pid(1), at: T0 })
      )
    ).toBe("notHost");
    expect(
      expectError(
        applyAction(lobbyOf(4), { type: "abortRound", by: pid(0), at: T0 })
      )
    ).toBe("wrongPhase");
  });
});

describe("closeVote", () => {
  const closeVote = (by: number, at: number): Action => ({
    type: "closeVote",
    by: pid(by),
    at,
  });

  it("fails a stalled vote and resumes the clock with the remaining time", () => {
    const stalled = run(
      playingOf(4),
      accuse(0, 1, T0 + 1_000),
      castVote(0, "spy", T0 + 2_000)
    );
    const deadline = T0 + 1_000 + 60_000;
    expect(expectError(applyAction(stalled, closeVote(0, deadline - 1)))).toBe(
      "timeNotExpired"
    );

    const { state, events } = expectOk(
      applyAction(stalled, closeVote(0, deadline))
    );
    expect(phaseOf(state)).toBe("playing");
    expect(events.map((e) => e.type)).toEqual(["voteFailed"]);
    expect(round(state).timer).toEqual({
      status: "running",
      deadlineAt: deadline + (ROUND - 1_000),
    });
    expect(Object.values(points(state)).every((p) => p === 0)).toBe(true);
  });

  it("is host-only and only while voting", () => {
    const voting = run(playingOf(4), accuse(0, 1));
    expect(expectError(applyAction(voting, closeVote(2, T0 + 10 ** 7)))).toBe(
      "notHost"
    );
    expect(
      expectError(applyAction(playingOf(4), closeVote(0, T0 + 10 ** 7)))
    ).toBe("wrongPhase");
  });

  it("cannot be used to force a successful vote", () => {
    const state = run(
      playingOf(4),
      accuse(0, 1),
      castVote(0, "spy"),
      castVote(2, "spy")
    );
    const closed = run(state, closeVote(0, T0 + 10 ** 7));
    expect(phaseOf(closed)).toBe("playing");
    expect(closed.lastRound).toBeNull();
  });
});

describe("players leaving mid-round", () => {
  const leave = (by: number, at = T0 + 4_000): Action => ({
    type: "leave",
    by: pid(by),
    at,
  });

  it("cancels the round without points when the spy leaves", () => {
    const state = run(playingOf(4), leave(1));
    expect(phaseOf(state)).toBe("lobby");
    expect(state.lastRound?.end).toEqual({
      kind: "cancelled",
      reason: "spyLeft",
    });
    expect(Object.values(points(state)).every((p) => p === 0)).toBe(true);
  });

  it("cancels when too few participants remain", () => {
    const state = run(playingOf(3), leave(2));
    expect(state.lastRound?.end).toEqual({
      kind: "cancelled",
      reason: "notEnoughPlayers",
    });
  });

  it("continues with one spy left when a second spy leaves", () => {
    const state = run(
      playingOf(6, [pid(1), pid(2)], { spyCount: 2 }),
      leave(1)
    );
    expect(phaseOf(state)).toBe("playing");
    expect(round(state).participants).not.toContain(pid(1));
  });

  it("ignores a waiting player leaving", () => {
    const state = run(
      playingOf(4),
      { type: "join", by: pid(7), at: T0, name: "Waiting" },
      leave(7)
    );
    expect(phaseOf(state)).toBe("playing");
    expect(round(state).participants).toHaveLength(4);
  });

  it("drops the vote and resumes the clock when the accused leaves", () => {
    const state = run(
      playingOf(5),
      accuse(0, 2, T0 + 1_000),
      leave(2, T0 + 8_000)
    );
    expect(phaseOf(state)).toBe("playing");
    expect(round(state).timer).toEqual({
      status: "running",
      deadlineAt: T0 + 8_000 + (ROUND - 1_000),
    });
  });

  it("closes the vote when the last missing voter leaves", () => {
    const state = run(
      playingOf(5),
      accuse(0, 2),
      castVote(0, "spy"),
      castVote(1, "spy"),
      castVote(3, "spy"),
      leave(4)
    );
    expect(phaseOf(state)).toBe("lobby");
    expect(state.lastRound?.end.kind).toBe("voteWrongPerson");
  });

  it("kicking a participant behaves like leaving and bans them", () => {
    const state = run(playingOf(5), {
      type: "kick",
      by: pid(0),
      at: T0 + 1,
      target: pid(3),
    });
    expect(round(state).participants).not.toContain(pid(3));
    expect(state.banned).toEqual([pid(3)]);
  });

  it("hands the host role over mid-round so the game keeps moving", () => {
    const state = run(playingOf(4), leave(0));
    expect(state.hostId).toBe(pid(1));
  });
});

describe("purity", () => {
  it("never mutates its input and bumps rev exactly once per change", () => {
    const before = deepFreeze(playingOf(4));
    const result = expectOk(applyAction(before, accuse(0, 2)));
    expect(result.state.rev).toBe(before.rev + 1);
    expect(before.stage.phase).toBe("playing");
  });

  it("returns the same reference and rev for rejected actions", () => {
    const before = deepFreeze(playingOf(4));
    expect(applyAction(before, accuse(0, 0)).ok).toBe(false);
    expect(before.rev).toBe(playingOf(4).rev);
  });

  it("survives a JSON round trip mid-game", () => {
    const state = run(playingOf(4), accuse(0, 2), castVote(0, "spy"));
    const copy = JSON.parse(JSON.stringify(state)) as RoomState;
    expect(copy).toEqual(state);
    const finished = run(copy, castVote(1, "spy"), castVote(3, "spy"));
    expect(finished.stage.phase).toBe("lobby");
  });

  it("exposes remaining time for both timer states", () => {
    expect(remainingMs({ status: "paused", remainingMs: 5 }, T0)).toBe(5);
    expect(remainingMs({ status: "running", deadlineAt: T0 + 9 }, T0)).toBe(9);
    expect(remainingMs({ status: "running", deadlineAt: T0 - 9 }, T0)).toBe(0);
  });
});
