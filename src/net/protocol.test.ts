import { describe, expect, it } from "vitest";

import {
  GuestMessageSchema,
  HostMessageSchema,
  IntentSchema,
} from "./protocol";

const ok = (
  schema: { safeParse(v: unknown): { success: boolean } },
  v: unknown
) => schema.safeParse(v).success;

describe("IntentSchema", () => {
  it("accepts every well-formed intent", () => {
    for (const intent of [
      { type: "leave" },
      { type: "kick", target: "player-2" },
      { type: "updateSettings", settings: { spyCount: 2, roundMs: 120_000 } },
      { type: "updateSettings", settings: {} },
      { type: "startRound" },
      { type: "accuse", accusedId: "player-2" },
      { type: "castVote", ballot: "spy" },
      { type: "guessLocation", locationId: "loc-1" },
      { type: "abortRound" },
    ]) {
      expect(ok(IntentSchema, intent), JSON.stringify(intent)).toBe(true);
    }
  });

  it("rejects extra keys, so identity and time cannot be smuggled in", () => {
    expect(ok(IntentSchema, { type: "startRound", by: "player-1" })).toBe(
      false
    );
    expect(ok(IntentSchema, { type: "accuse", accusedId: "x", at: 1 })).toBe(
      false
    );
    expect(
      ok(IntentSchema, { type: "startRound", deal: { spyIds: ["player-1"] } })
    ).toBe(false);
  });

  it("rejects unknown types, bad values and host-only actions", () => {
    expect(ok(IntentSchema, { type: "timeUp" })).toBe(false);
    expect(ok(IntentSchema, { type: "join", name: "x" })).toBe(false);
    expect(ok(IntentSchema, { type: "castVote", ballot: "maybe" })).toBe(false);
    expect(ok(IntentSchema, { type: "kick" })).toBe(false);
    expect(ok(IntentSchema, { type: "guessLocation", locationId: "" })).toBe(
      false
    );
    expect(
      ok(IntentSchema, { type: "updateSettings", settings: { spyCount: 3 } })
    ).toBe(false);
    expect(
      ok(IntentSchema, { type: "updateSettings", settings: { roundMs: 1.5 } })
    ).toBe(false);
    expect(ok(IntentSchema, "startRound")).toBe(false);
    expect(ok(IntentSchema, null)).toBe(false);
  });
});

describe("GuestMessageSchema", () => {
  it("accepts join, intent and ping", () => {
    expect(ok(GuestMessageSchema, { v: 1, t: "join", name: "Ann" })).toBe(true);
    expect(
      ok(GuestMessageSchema, { v: 1, t: "intent", intent: { type: "leave" } })
    ).toBe(true);
    expect(ok(GuestMessageSchema, { v: 1, t: "ping", n: 0 })).toBe(true);
  });

  it("rejects wrong versions, oversized names and unknown messages", () => {
    expect(ok(GuestMessageSchema, { v: 2, t: "join", name: "Ann" })).toBe(
      false
    );
    expect(
      ok(GuestMessageSchema, { v: 1, t: "join", name: "x".repeat(65) })
    ).toBe(false);
    expect(ok(GuestMessageSchema, { v: 1, t: "state" })).toBe(false);
    expect(ok(GuestMessageSchema, { v: 1, t: "ping", n: -1 })).toBe(false);
    expect(ok(GuestMessageSchema, { v: 1, t: "join", name: "A", x: 1 })).toBe(
      false
    );
    expect(
      ok(GuestMessageSchema, JSON.parse('{"__proto__":{"t":"join"}}'))
    ).toBe(false);
  });
});

describe("HostMessageSchema", () => {
  const view = {
    code: "ABCDEF",
    rev: 1,
    you: "player-1",
    phase: "lobby",
    players: [],
  };
  const state = {
    v: 1,
    t: "state",
    seq: 0,
    hostNow: 1,
    online: [],
    view,
    events: [],
  };

  it("accepts a well-formed state and the control messages", () => {
    expect(ok(HostMessageSchema, state)).toBe(true);
    expect(ok(HostMessageSchema, { v: 1, t: "pong", n: 1, hostNow: 5 })).toBe(
      true
    );
    expect(
      ok(HostMessageSchema, { v: 1, t: "rejected", error: "notHost" })
    ).toBe(true);
    for (const t of ["kicked", "left", "closed"]) {
      expect(ok(HostMessageSchema, { v: 1, t })).toBe(true);
    }
  });

  it("rejects malformed views, events and unknown errors", () => {
    expect(ok(HostMessageSchema, { ...state, view: { rev: 1 } })).toBe(false);
    expect(
      ok(HostMessageSchema, { ...state, view: { ...view, phase: "x" } })
    ).toBe(false);
    expect(
      ok(HostMessageSchema, { ...state, events: [{ type: "nope" }] })
    ).toBe(false);
    expect(ok(HostMessageSchema, { ...state, seq: -1 })).toBe(false);
    expect(ok(HostMessageSchema, { v: 1, t: "rejected", error: "weird" })).toBe(
      false
    );
    expect(
      ok(HostMessageSchema, { ...state, online: Array(13).fill("player-1") })
    ).toBe(false);
  });
});
