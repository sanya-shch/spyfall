import { describe, expect, it, vi } from "vitest";

import { type RoomState, createSeededRng, rebaseTime } from "../core";
import {
  LOCS,
  T0,
  deepFreeze,
  lobbyOf,
  pid,
  playingOf,
  run,
} from "../core/testing";
import { createManualClock } from "./clock";
import { createGuestSession, type GuestSession } from "./guest";
import { createHostSession, type HostSession } from "./host";
import { createMemoryNetwork } from "./memory-transport";
import { parseRoomState } from "./state-schema";

const HOST = pid(0);

// What a page reload does to a host: the tab dies, only storage survives.
const persisted = (state: RoomState): RoomState => {
  const restored = parseRoomState(JSON.parse(JSON.stringify(state)));
  if (!restored) throw new Error("state did not survive a round trip");
  return restored;
};

async function room(guestCount: number, graceMs = 30_000, seed = 7) {
  const net = createMemoryNetwork();
  const clock = createManualClock(T0);
  const open = (
    initialState?: RoomState,
    onStateChange?: (s: RoomState) => void
  ) =>
    createHostSession({
      transport: net.createHost(HOST, "ABCDEF"),
      clock,
      rng: createSeededRng(seed),
      pool: LOCS,
      code: "ABCDEF",
      hostName: "Host",
      graceMs,
      ...(initialState ? { initialState } : {}),
      ...(onStateChange ? { onStateChange } : {}),
    });
  const host = await open();
  const guests = new Map<string, GuestSession>();
  for (let i = 1; i <= guestCount; i++) {
    guests.set(
      pid(i),
      await createGuestSession({
        transport: net.createGuest(pid(i), host.roomId),
        clock: createManualClock(T0),
        name: `Player ${i}`,
      })
    );
  }
  await net.flush();
  return { net, clock, host, guests, open };
}

const phase = (host: HostSession) => host.getAuthoritativeState().stage.phase;
const roundOf = (host: HostSession) => {
  const s = host.getAuthoritativeState();
  if (s.stage.phase === "lobby") throw new Error("no round");
  return s.stage.round;
};

describe("resuming a host after a reload", () => {
  it("brings guests back into the same game with the same secrets", async () => {
    const { net, host, guests, open } = await room(3);
    host.send({ type: "startRound" });
    await net.flush();
    const before = host.getAuthoritativeState();
    const spy = roundOf(host).spyIds[0] as string;
    const location = roundOf(host).location.id;

    net.disconnect(HOST);
    await net.flush();
    for (const g of guests.values())
      expect(g.getSnapshot().status).toBe("hostLost");

    const reborn = await open(persisted(before));
    await net.flush();

    expect(reborn.getAuthoritativeState()).toEqual(before);
    for (const [id, g] of guests) {
      const snap = g.getSnapshot();
      expect(snap.status, id).toBe("joined");
      expect(snap.view?.round?.role).toBe(id === spy ? "spy" : "civilian");
      expect(snap.view?.round?.location?.id ?? null).toBe(
        id === spy ? null : location
      );
      expect(snap.online).toContain(id);
    }
  });

  it("keeps playing: votes, scoring and the round clock work on the new host", async () => {
    const { net, clock, host, guests, open } = await room(3);
    host.send({ type: "startRound" });
    await net.flush();
    const spy = roundOf(host).spyIds[0] as string;

    net.disconnect(HOST);
    await net.flush();
    const reborn = await open(persisted(host.getAuthoritativeState()));
    await net.flush();

    const accuser = roundOf(reborn).participants.find(
      (p) => p !== spy
    ) as string;
    const send = (id: string, i: Parameters<HostSession["send"]>[0]) =>
      (id === HOST ? reborn : guests.get(id))?.send(i);
    send(accuser, { type: "accuse", accusedId: spy });
    for (const id of roundOf(reborn).participants.filter((p) => p !== spy)) {
      send(id, { type: "castVote", ballot: "spy" });
    }
    await net.flush();
    expect(reborn.getAuthoritativeState().lastRound?.end.kind).toBe(
      "voteCaughtSpy"
    );

    // A second round on the resumed host still ends by its own clock.
    reborn.send({ type: "startRound" });
    await net.flush();
    clock.advance(600_000);
    await net.flush();
    expect(reborn.getAuthoritativeState().lastRound?.end.kind).toBe("timeUp");
  });

  it("restarts the round clock from the persisted deadline", async () => {
    const { net, clock, host, open } = await room(3);
    host.send({ type: "startRound" });
    await net.flush();
    const saved = persisted(host.getAuthoritativeState());

    net.disconnect(HOST);
    clock.advance(100_000); // the page was closed for a while
    const reborn = await open(rebaseTime(saved, T0, clock.now()));
    await net.flush();

    // The 100 s away did not count against the round.
    clock.advance(599_999);
    await net.flush();
    expect(phase(reborn)).toBe("playing");
    clock.advance(1);
    await net.flush();
    expect(reborn.getAuthoritativeState().lastRound?.end.kind).toBe("timeUp");
  });

  it("closes a vote that was open when the page reloaded", async () => {
    const { net, clock, host, open } = await room(3);
    host.send({ type: "startRound" });
    await net.flush();
    const [a, b] = roundOf(host).participants as [string, string];
    host.send(
      a === HOST
        ? { type: "accuse", accusedId: b }
        : { type: "accuse", accusedId: a }
    );
    await net.flush();
    expect(phase(host)).toBe("voting");

    net.disconnect(HOST);
    const reborn = await open(persisted(host.getAuthoritativeState()));
    await net.flush();
    clock.advance(60_000);
    await net.flush();
    expect(phase(reborn)).toBe("playing");
  });

  it("removes players who never come back, and keeps those who do", async () => {
    const { net, clock, host, guests, open } = await room(3, 5_000);
    net.disconnect(HOST);
    net.disconnect(pid(2)); // this one is gone for good
    await net.flush();

    const reborn = await open(persisted(host.getAuthoritativeState()));
    await net.flush();
    clock.advance(4_999);
    await net.flush();
    expect(reborn.getAuthoritativeState().players).toHaveLength(4);

    clock.advance(1);
    await net.flush();
    const ids = reborn.getAuthoritativeState().players.map((p) => p.id);
    expect(ids).toEqual([HOST, pid(1), pid(3)]);
    expect(guests.get(pid(1))?.getSnapshot().status).toBe("joined");
  });

  it("cancels the round if the spy does not return", async () => {
    // Find a seed that makes a guest (not the host) the spy, so this always runs.
    let seed = 1;
    for (; seed < 50; seed++) {
      const probe = await room(3, 5_000, seed);
      probe.host.send({ type: "startRound" });
      await probe.net.flush();
      if (roundOf(probe.host).spyIds[0] !== HOST) break;
    }
    const { net, clock, host, open } = await room(3, 5_000, seed);
    host.send({ type: "startRound" });
    await net.flush();
    const spy = roundOf(host).spyIds[0] as string;
    expect(spy).not.toBe(HOST);

    net.disconnect(HOST);
    net.disconnect(spy);
    await net.flush();
    const reborn = await open(persisted(host.getAuthoritativeState()));
    clock.advance(5_000);
    await net.flush();
    expect(reborn.getAuthoritativeState().lastRound?.end).toEqual({
      kind: "cancelled",
      reason: "spyLeft",
    });
  });

  it("refuses a room that belongs to another host", async () => {
    const net = createMemoryNetwork();
    const foreign = lobbyOf(3); // its host is player-0
    await expect(
      createHostSession({
        transport: net.createHost("someone-else-1", "ABCDEF"),
        clock: createManualClock(T0),
        rng: createSeededRng(1),
        pool: LOCS,
        code: "ABCDEF",
        hostName: "Host",
        initialState: foreign,
      })
    ).rejects.toThrow(/not that room's host/);
  });

  it("reports the restored state and every later change for persistence", async () => {
    const { net, host, open } = await room(2);
    net.disconnect(HOST);
    const saved = vi.fn();
    const reborn = await open(persisted(host.getAuthoritativeState()), saved);
    await net.flush();
    expect(saved).toHaveBeenCalledTimes(1);

    reborn.send({ type: "updateSettings", settings: { roundMs: 300_000 } });
    expect(saved).toHaveBeenCalledTimes(2);
    expect(saved.mock.calls[1]?.[0].settings.roundMs).toBe(300_000);
    reborn.send({ type: "kick", target: pid(1) });
    await net.flush();
    expect(saved.mock.lastCall?.[0].banned).toEqual([pid(1)]);
  });
});

describe("persisted state is not trusted blindly", () => {
  const good = () => JSON.parse(JSON.stringify(playingOf(4)));

  it("accepts what the reducer produced, in every phase", () => {
    const voting = run(playingOf(4), {
      type: "accuse",
      by: pid(0),
      at: T0 + 1_000,
      accusedId: pid(2),
    });
    const finished = run(playingOf(4), {
      type: "abortRound",
      by: pid(0),
      at: T0 + 9,
    });
    for (const state of [
      lobbyOf(1),
      lobbyOf(12),
      playingOf(5),
      voting,
      finished,
    ]) {
      expect(
        parseRoomState(JSON.parse(JSON.stringify(deepFreeze(state))))
      ).toEqual(state);
    }
  });

  it("rejects wrong shapes, extra keys and impossible values", () => {
    // Hand-edited JSON is exactly what this test models, so a loose type is the point.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mutations: ((s: Record<string, any>) => void)[] = [
      (s) => (s.code = "abc"),
      (s) => (s.extra = true),
      (s) => (s.rev = -1),
      (s) => (s.settings.roundMs = 5),
      (s) => (s.players[1].points = -3),
      (s) => (s.players[1].points = 1.5),
      (s) => (s.players = []),
      (s) => (s.stage.round.timer = { status: "running" }),
      (s) => (s.stage.round.spyIds = []),
      (s) => (s.stage.phase = "finished"),
      (s) => (s.hostId = "ghost-player-9"),
      (s) => (s.banned = [s.players[1].id]),
      (s) => (s.stage.round.participants = ["a", "b"]),
    ];
    for (const [i, mutate] of mutations.entries()) {
      const state = good();
      mutate(state);
      expect(parseRoomState(state), `mutation ${i}`).toBeNull();
    }
  });

  it("rejects junk", () => {
    for (const junk of [null, undefined, 42, "x", [], {}, { code: "ABCDEF" }]) {
      expect(parseRoomState(junk)).toBeNull();
    }
  });
});
