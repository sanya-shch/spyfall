import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LOCS, T0, lobbyOf, pid, playingOf } from "../core/testing";
import {
  MAX_AGE_MS,
  clearSaved,
  loadSaved,
  roomCodeOf,
  saveGuest,
  saveHost,
} from "./saved-session";

// jsdom is not needed for plain storage logic: a tiny in-memory Storage will do.
function installStorage(throwing = false) {
  const data = new Map<string, string>();
  const fail = () => {
    throw new Error("storage blocked");
  };
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => (throwing ? fail() : (data.get(k) ?? null)),
    setItem: (k: string, v: string) =>
      throwing ? fail() : void data.set(k, v),
    removeItem: (k: string) => (throwing ? fail() : void data.delete(k)),
  });
  return data;
}

const ID = "ABCDEF~9fX2kLm8pQr7vBn3wZy4xT";

beforeEach(() => void installStorage());
afterEach(() => vi.unstubAllGlobals());

describe("saved host rooms", () => {
  it("round-trips a room and reports its code", () => {
    const state = playingOf(4);
    saveHost(state, T0);
    const saved = loadSaved(T0 + 1_000);
    expect(saved?.kind).toBe("host");
    expect(saved?.kind === "host" && saved.state).toEqual(state);
    expect(saved && roomCodeOf(saved)).toBe("ABCDEF");
  });

  it("forgets rooms older than three hours", () => {
    saveHost(lobbyOf(3), T0);
    expect(loadSaved(T0 + MAX_AGE_MS)).not.toBeNull();
    expect(loadSaved(T0 + MAX_AGE_MS + 1)).toBeNull();
    expect(loadSaved(T0)).toBeNull(); // and the stale one was erased
  });

  it("rejects saves that claim to be from the future", () => {
    saveHost(lobbyOf(3), T0 + 10 * 60_000);
    expect(loadSaved(T0)).toBeNull();
  });

  it("drops a room whose state was tampered with", () => {
    const data = installStorage();
    saveHost(playingOf(4), T0);
    const stored = JSON.parse(data.get("spyfall:session") as string);
    stored.state.players[1].points = -50;
    data.set("spyfall:session", JSON.stringify(stored));
    expect(loadSaved(T0)).toBeNull();
    expect(data.has("spyfall:session")).toBe(false);
  });
});

describe("saved guest seats", () => {
  it("round-trips the invite and the accepted name", () => {
    saveGuest(ID, "Sasha", T0);
    expect(loadSaved(T0)).toEqual({
      kind: "guest",
      savedAt: T0,
      roomId: ID,
      name: "Sasha",
    });
    expect(roomCodeOf(loadSaved(T0)!)).toBe("ABCDEF");
  });

  it("rejects a malformed invite id", () => {
    saveGuest("not-an-invite", "Sasha", T0);
    expect(loadSaved(T0)).toBeNull();
  });
});

describe("robustness", () => {
  it("ignores missing, corrupt and unknown data", () => {
    const data = installStorage();
    expect(loadSaved()).toBeNull();
    for (const junk of [
      "{oops",
      "null",
      "[]",
      '{"v":2,"kind":"host"}',
      '{"v":1,"kind":"x"}',
      JSON.stringify({ v: 1, kind: "host", savedAt: 1, state: {}, extra: 1 }),
    ]) {
      data.set("spyfall:session", junk);
      expect(loadSaved(T0), junk).toBeNull();
    }
  });

  it("never throws when storage is blocked", () => {
    installStorage(true);
    expect(() => saveHost(lobbyOf(2))).not.toThrow();
    expect(() => saveGuest(ID, "x")).not.toThrow();
    expect(() => clearSaved()).not.toThrow();
    expect(loadSaved()).toBeNull();
  });

  it("clears on request", () => {
    saveGuest(ID, "Sasha", T0);
    clearSaved();
    expect(loadSaved(T0)).toBeNull();
  });

  it("keeps the location list out of the way (sanity: state is small)", () => {
    const data = installStorage();
    saveHost(playingOf(8), T0);
    expect((data.get("spyfall:session") as string).length).toBeLessThan(20_000);
    expect(LOCS.length).toBeGreaterThan(0);
    void pid;
  });
});
