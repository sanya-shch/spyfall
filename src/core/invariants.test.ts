import { describe, expect, it } from "vitest";

import { applyAction } from "./reducer";
import { checkRoomInvariants, rebaseTime } from "./invariants";
import { T0, expectOk, lobbyOf, pid, playingOf, run } from "./testing";
import type { RoomState } from "./types";

const voting = () =>
  run(playingOf(4), {
    type: "accuse",
    by: pid(0),
    at: T0 + 1_000,
    accusedId: pid(2),
  });

describe("checkRoomInvariants", () => {
  it("accepts every state the reducer reaches", () => {
    const states: RoomState[] = [
      lobbyOf(1),
      lobbyOf(5),
      playingOf(4),
      voting(),
      run(playingOf(4), { type: "abortRound", by: pid(0), at: T0 + 5 }),
    ];
    for (const state of states) expect(checkRoomInvariants(state)).toBeNull();
  });

  it("names each way a state can be corrupt", () => {
    const base = playingOf(4);
    if (base.stage.phase !== "playing") throw new Error("setup");
    const { round } = base.stage;
    const broken: [string, RoomState][] = [
      [
        "duplicate",
        { ...base, players: [...base.players, base.players[0] as never] },
      ],
      ["host", { ...base, hostId: "nobody-here" }],
      ["banned", { ...base, banned: [pid(1)] }],
      [
        "points",
        {
          ...base,
          players: base.players.map((p, i) =>
            i === 1 ? { ...p, points: -1 } : p
          ),
        },
      ],
      [
        "participant",
        {
          ...base,
          stage: {
            phase: "playing",
            round: {
              ...round,
              participants: [...round.participants, "ghost-player-1"],
            },
          },
        },
      ],
      [
        "spy",
        {
          ...base,
          stage: {
            phase: "playing",
            round: { ...round, spyIds: ["ghost-player-1"] },
          },
        },
      ],
      [
        "location",
        {
          ...base,
          stage: {
            phase: "playing",
            round: { ...round, location: { id: "nope", title: "Nope" } },
          },
        },
      ],
      [
        "timer",
        {
          ...base,
          stage: {
            phase: "playing",
            round: { ...round, timer: { status: "paused", remainingMs: 5 } },
          },
        },
      ],
      [
        "lastRound",
        {
          ...base,
          lastRound: {
            end: { kind: "timeUp" },
            spyIds: [],
            location: round.location,
            deltas: [],
            endedAt: 0,
          },
        },
      ],
    ];
    for (const [name, state] of broken) {
      expect(checkRoomInvariants(state), name).not.toBeNull();
    }
  });

  it("rejects an open ballot box that is already complete", () => {
    const state = voting();
    if (state.stage.phase !== "voting") throw new Error("setup");
    const { vote } = state.stage;
    const full = {
      ...state,
      stage: {
        ...state.stage,
        vote: {
          ...vote,
          ballots: [pid(0), pid(1), pid(3)].map((voterId) => ({
            voterId,
            ballot: "spy" as const,
          })),
        },
      },
    };
    expect(checkRoomInvariants(full)).toMatch(/complete ballot box/);
  });
});

describe("rebaseTime", () => {
  it("gives the round back the time the host was away", () => {
    const state = playingOf(4);
    if (
      state.stage.phase !== "playing" ||
      state.stage.round.timer.status !== "running"
    )
      throw new Error("setup");
    const before = state.stage.round.timer.deadlineAt;
    const out = rebaseTime(state, T0 + 10_000, T0 + 70_000);
    if (
      out.stage.phase !== "playing" ||
      out.stage.round.timer.status !== "running"
    )
      throw new Error("setup");
    expect(out.stage.round.timer.deadlineAt).toBe(before + 60_000);
    expect(out.rev).toBe(state.rev + 1);
    expect(checkRoomInvariants(out)).toBeNull();
  });

  it("also extends an open vote, and leaves a paused round clock alone", () => {
    const state = voting();
    if (state.stage.phase !== "voting") throw new Error("setup");
    const out = rebaseTime(state, T0 + 2_000, T0 + 32_000);
    if (out.stage.phase !== "voting") throw new Error("setup");
    expect(out.stage.vote.deadlineAt).toBe(
      state.stage.vote.deadlineAt + 30_000
    );
    expect(out.stage.round.timer).toEqual(state.stage.round.timer);
  });

  it("does nothing in the lobby, with no time away, or if the clock went backwards", () => {
    const lobby = lobbyOf(3);
    expect(rebaseTime(lobby, T0, T0 + 99)).toBe(lobby);
    const playing = playingOf(4);
    expect(rebaseTime(playing, T0 + 5, T0 + 5)).toBe(playing);
    expect(rebaseTime(playing, T0 + 50, T0 + 10)).toBe(playing);
  });

  it("still lets the reducer play on after a rebase", () => {
    const rebased = rebaseTime(playingOf(4), T0, T0 + 120_000);
    const result = expectOk(
      applyAction(rebased, {
        type: "accuse",
        by: pid(0),
        at: T0 + 120_000,
        accusedId: pid(2),
      })
    );
    expect(result.state.stage.phase).toBe("voting");
  });
});
