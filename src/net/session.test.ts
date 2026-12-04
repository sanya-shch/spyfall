import { describe, expect, it } from "vitest";

import { type RoomView, createSeededRng } from "../core";
import { LOCS, pid } from "../core/testing";
import { type ManualClock, createManualClock } from "./clock";
import { createGuestSession, type GuestSession } from "./guest";
import { FAREWELL_MS, createHostSession, type HostSession } from "./host";
import { createMemoryNetwork } from "./memory-transport";
import type { Intent } from "./protocol";
import type { Session } from "./session";

const HOST = pid(0);

interface Fixture {
  net: ReturnType<typeof createMemoryNetwork>;
  clock: ManualClock;
  host: HostSession;
  guests: GuestSession[];
  // Every session by player id, the host included.
  sessions: Map<string, Session>;
  flush: () => Promise<void>;
  view: (id: string) => RoomView;
}

async function fixture(
  guestCount: number,
  options: {
    graceMs?: number;
    rateLimit?: { burst: number; perSecond: number };
  } = {}
): Promise<Fixture> {
  const net = createMemoryNetwork();
  const clock = createManualClock();
  const host = await createHostSession({
    transport: net.createHost(HOST, "ABCDEF"),
    clock,
    rng: createSeededRng(7),
    pool: LOCS,
    code: "ABCDEF",
    hostName: "Host",
    ...options,
  });
  const guests: GuestSession[] = [];
  const sessions = new Map<string, Session>([[HOST, host]]);
  for (let i = 1; i <= guestCount; i++) {
    const guest = await createGuestSession({
      transport: net.createGuest(pid(i), host.roomId),
      clock: createManualClock(clock.now()),
      name: `Player ${i}`,
    });
    guests.push(guest);
    sessions.set(pid(i), guest);
  }
  await net.flush();
  return {
    net,
    clock,
    host,
    guests,
    sessions,
    flush: net.flush,
    view(id) {
      const view = sessions.get(id)?.getSnapshot().view;
      if (!view) throw new Error(`no view for ${id}`);
      return view;
    },
  };
}

const intent = (f: Fixture, id: string, i: Intent) =>
  f.sessions.get(id)?.send(i);
const round = (f: Fixture) => {
  const state = f.host.getAuthoritativeState();
  if (state.stage.phase === "lobby") throw new Error("no round");
  return state.stage.round;
};

async function startRound(f: Fixture) {
  intent(f, HOST, { type: "startRound" });
  await f.flush();
  return round(f);
}

describe("joining", () => {
  it("seats guests and shows everyone the same lobby", async () => {
    const f = await fixture(3);
    for (const id of f.sessions.keys()) {
      const snap = f.sessions.get(id)?.getSnapshot();
      expect(snap?.status).toBe("joined");
      expect(snap?.view?.players.map((p) => p.name)).toEqual([
        "Host",
        "Player 1",
        "Player 2",
        "Player 3",
      ]);
      expect(snap?.view?.you).toBe(id);
      expect(snap?.online).toHaveLength(4);
    }
  });

  it("refuses a taken name and lets the guest retry with another", async () => {
    const f = await fixture(0);
    const guest = await createGuestSession({
      transport: f.net.createGuest(pid(1), f.host.roomId),
      clock: createManualClock(),
      name: "HOST",
    });
    await f.flush();
    expect(guest.getSnapshot().status).toBe("rejected");
    expect(guest.getSnapshot().rejection?.error).toBe("nameTaken");

    guest.join("Someone else");
    await f.flush();
    expect(guest.getSnapshot().status).toBe("joined");
    expect(f.host.getAuthoritativeState().players).toHaveLength(2);
  });

  it("refuses the thirteenth player", async () => {
    const f = await fixture(11);
    const late = await createGuestSession({
      transport: f.net.createGuest(pid(20), f.host.roomId),
      clock: createManualClock(),
      name: "Late",
    });
    await f.flush();
    expect(late.getSnapshot().rejection?.error).toBe("roomFull");
  });

  it("ignores a repeated join from a seated player", async () => {
    const f = await fixture(2);
    const rev = f.host.getAuthoritativeState().rev;
    f.guests[0]?.join("Renamed?");
    await f.flush();
    expect(f.host.getAuthoritativeState().rev).toBe(rev);
    expect(f.view(pid(1)).players[1]?.name).toBe("Player 1");
  });
});

describe("a round over the wire", () => {
  it("deals roles and never sends a secret to the wrong player", async () => {
    const f = await fixture(4);
    const r = await startRound(f);
    const spy = r.spyIds[0] as string;

    for (const id of f.sessions.keys()) {
      const view = f.view(id);
      expect(view.phase).toBe("playing");
      expect(view.round?.role).toBe(id === spy ? "spy" : "civilian");
      expect(view.round?.location?.id ?? null).toBe(
        id === spy ? null : r.location.id
      );
    }

    // Audit every byte the host ever put on the wire.
    const states = f.net.log.filter(
      (e) => (e.message as { t?: string }).t === "state"
    );
    expect(states.length).toBeGreaterThan(0);
    for (const entry of states) {
      const message = entry.message as { view: RoomView };
      const json = JSON.stringify(message);
      if (message.view.lastRound === null) expect(json).not.toContain("spyIds");
      if (message.view.round) {
        const civilian = message.view.round.role === "civilian";
        expect(message.view.round.location !== null).toBe(civilian);
        expect(message.view.round.role === "spy").toBe(entry.to === spy);
      }
    }
  });

  it("scores a unanimous vote on the spy and reveals the truth afterwards", async () => {
    const f = await fixture(3);
    const r = await startRound(f);
    const spy = r.spyIds[0] as string;
    const civilians = r.participants.filter((id) => id !== spy);
    const accuser = civilians[0] as string;

    intent(f, accuser, { type: "accuse", accusedId: spy });
    await f.flush();
    expect(f.view(HOST).phase).toBe("voting");
    expect(f.view(HOST).vote?.accusedId).toBe(spy);

    for (const id of r.participants.filter((p) => p !== spy)) {
      intent(f, id, { type: "castVote", ballot: "spy" });
    }
    await f.flush();

    const view = f.view(HOST);
    expect(view.phase).toBe("lobby");
    expect(view.lastRound?.end.kind).toBe("voteCaughtSpy");
    expect(view.lastRound?.spyIds).toEqual([spy]);
    expect(view.lastRound?.location.id).toBe(r.location.id);
    const points = Object.fromEntries(
      view.players.map((p) => [p.id, p.points])
    );
    expect(points[accuser]).toBe(2);
    expect(points[spy]).toBe(0);
    for (const id of civilians.filter((c) => c !== accuser)) {
      expect(points[id]).toBe(1);
    }
    // Everyone's own screen agrees.
    for (const id of f.sessions.keys()) {
      expect(f.view(id).lastRound?.end.kind).toBe("voteCaughtSpy");
    }
  });

  it("tells every player when a vote fails", async () => {
    const f = await fixture(3);
    const r = await startRound(f);
    const [a, b, c, d] = r.participants as [string, string, string, string];
    intent(f, a, { type: "accuse", accusedId: b });
    intent(f, a, { type: "castVote", ballot: "spy" });
    intent(f, d, { type: "castVote", ballot: "spy" });
    intent(f, c, { type: "castVote", ballot: "not_spy" });
    await f.flush();
    const snap = f.sessions.get(c)?.getSnapshot();
    expect(snap?.events.map((e) => e.type)).toEqual(["voteFailed"]);
    expect(snap?.view?.phase).toBe("playing");
  });

  it("lets a spy end the round by naming the location", async () => {
    const f = await fixture(3);
    const r = await startRound(f);
    const spy = r.spyIds[0] as string;
    intent(f, spy, { type: "guessLocation", locationId: r.location.id });
    await f.flush();
    const points = Object.fromEntries(
      f.view(spy).players.map((p) => [p.id, p.points])
    );
    expect(points[spy]).toBe(4);
    expect(f.view(spy).lastRound?.end.kind).toBe("spyGuessedRight");
  });
});

describe("authority", () => {
  it("only the host can start a round, and the guest is told so", async () => {
    const f = await fixture(3);
    intent(f, pid(1), { type: "startRound" });
    await f.flush();
    expect(f.view(HOST).phase).toBe("lobby");
    expect(f.sessions.get(pid(1))?.getSnapshot().rejection?.error).toBe(
      "notHost"
    );
  });

  it("answers an unseated peer with notAPlayer and changes nothing", async () => {
    const f = await fixture(2);
    const stranger = f.net.createGuest("stranger-1", f.host.roomId);
    const received: unknown[] = [];
    stranger.onHostMessage((m) => received.push(m));
    const rev = f.host.getAuthoritativeState().rev;
    stranger.sendToHost({ v: 1, t: "intent", intent: { type: "abortRound" } });
    stranger.sendToHost({
      v: 1,
      t: "intent",
      intent: { type: "accuse", accusedId: pid(1) },
    });
    await f.flush();
    expect(received).toEqual([
      { v: 1, t: "rejected", error: "notAPlayer" },
      { v: 1, t: "rejected", error: "notAPlayer" },
    ]);
    expect(f.host.getAuthoritativeState().rev).toBe(rev);
  });

  it("silently ignores malformed and forged messages", async () => {
    const f = await fixture(2);
    const rogue = f.net.createGuest("rogue-user", f.host.roomId);
    const received: unknown[] = [];
    rogue.onHostMessage((m) => received.push(m));
    const before = f.host.getAuthoritativeState();

    for (const garbage of [
      null,
      "hello",
      42,
      [],
      { v: 1 },
      { v: 2, t: "join", name: "x" },
      { v: 1, t: "intent", intent: { type: "startRound", by: HOST } },
      { v: 1, t: "intent", intent: { type: "timeUp" } },
      { v: 1, t: "state", view: {} },
      JSON.parse('{"v":1,"t":"join","name":"x","__proto__":{"isAdmin":true}}'),
    ]) {
      rogue.sendToHost(garbage);
    }
    await f.flush();
    expect(received).toEqual([]);
    expect(f.host.getAuthoritativeState()).toBe(before);
  });

  it("rate-limits a flooding guest without affecting others", async () => {
    const f = await fixture(1, { rateLimit: { burst: 5, perSecond: 1 } });
    const flooder = f.net.createGuest("flooder-1", f.host.roomId);
    let pongs = 0;
    flooder.onHostMessage(() => void (pongs += 1));
    for (let n = 0; n < 200; n++) flooder.sendToHost({ v: 1, t: "ping", n });
    await f.flush();
    expect(pongs).toBe(5);

    f.clock.advance(1_000);
    flooder.sendToHost({ v: 1, t: "ping", n: 999 });
    await f.flush();
    expect(pongs).toBe(6);

    // Other guests keep their own budget.
    intent(f, HOST, { type: "updateSettings", settings: { roundMs: 120_000 } });
    f.guests[0]?.send({ type: "leave" });
    await f.flush();
    expect(f.host.getAuthoritativeState().players).toHaveLength(1);
  });

  it("host kicks and bans a guest", async () => {
    const f = await fixture(3);
    intent(f, HOST, { type: "kick", target: pid(2) });
    await f.flush();
    expect(f.sessions.get(pid(2))?.getSnapshot().status).toBe("kicked");
    expect(f.host.getAuthoritativeState().banned).toEqual([pid(2)]);
    expect(f.view(HOST).players.map((p) => p.id)).not.toContain(pid(2));

    // The ban follows the goodbye by a short grace period.
    f.clock.advance(FAREWELL_MS);
    await f.flush();
    const retry = f.net.createGuest(pid(2), f.host.roomId);
    const errors: string[] = [];
    retry.onError((e) => errors.push(e.code));
    await f.flush();
    expect(errors).toEqual(["banned"]);
  });

  it("a guest can leave and is told it is done", async () => {
    const f = await fixture(3);
    intent(f, pid(1), { type: "leave" });
    await f.flush();
    expect(f.sessions.get(pid(1))?.getSnapshot().status).toBe("left");
    expect(f.view(HOST).players).toHaveLength(3);
  });

  it("closes the room for everyone when the host leaves", async () => {
    const f = await fixture(2);
    intent(f, HOST, { type: "leave" });
    await f.flush();
    for (const guest of f.guests) {
      expect(guest.getSnapshot().status).toBe("closed");
    }
    expect(f.host.getSnapshot().status).toBe("closed");
  });
});

describe("the round clock", () => {
  it("ends the round on the host when time runs out", async () => {
    const f = await fixture(3);
    const r = await startRound(f);
    const spy = r.spyIds[0] as string;
    f.clock.advance(599_999);
    await f.flush();
    expect(f.view(HOST).phase).toBe("playing");

    f.clock.advance(1);
    await f.flush();
    expect(f.view(HOST).lastRound?.end.kind).toBe("timeUp");
    expect(f.view(spy).players.find((p) => p.id === spy)?.points).toBe(2);
  });

  it("pauses during a vote and resumes with the remaining time", async () => {
    const f = await fixture(3);
    const r = await startRound(f);
    const [a, b, c, d] = r.participants as [string, string, string, string];

    f.clock.advance(1_000);
    intent(f, a, { type: "accuse", accusedId: b });
    await f.flush();

    f.clock.advance(30_000); // the vote is open, the round clock is not running
    await f.flush();
    expect(f.view(HOST).phase).toBe("voting");

    intent(f, a, { type: "castVote", ballot: "spy" });
    intent(f, d, { type: "castVote", ballot: "spy" });
    intent(f, c, { type: "castVote", ballot: "not_spy" });
    await f.flush();
    expect(f.view(HOST).phase).toBe("playing");

    f.clock.advance(598_999);
    await f.flush();
    expect(f.view(HOST).phase).toBe("playing");
    f.clock.advance(1);
    await f.flush();
    expect(f.view(HOST).lastRound?.end.kind).toBe("timeUp");
  });

  it("fails a stalled vote on the host clock so a silent voter cannot block the game", async () => {
    const f = await fixture(3);
    const r = await startRound(f);
    const [a, b, c] = r.participants as [string, string, string];
    f.clock.advance(1_000);
    intent(f, a, { type: "accuse", accusedId: b });
    intent(f, c, { type: "castVote", ballot: "spy" });
    await f.flush();
    expect(f.view(HOST).phase).toBe("voting");

    f.clock.advance(59_999);
    await f.flush();
    expect(f.view(HOST).phase).toBe("voting");

    f.clock.advance(1);
    await f.flush();
    const snap = f.sessions.get(c)?.getSnapshot();
    expect(snap?.view?.phase).toBe("playing");
    expect(snap?.events.map((e) => e.type)).toEqual(["voteFailed"]);

    // The round clock picked up where it paused, so the round still ends.
    f.clock.advance(598_999);
    await f.flush();
    expect(f.view(HOST).phase).toBe("playing");
    f.clock.advance(1);
    await f.flush();
    expect(f.view(HOST).lastRound?.end.kind).toBe("timeUp");
  });

  it("does not leave a stray timer behind once the round is over", async () => {
    const f = await fixture(3);
    const r = await startRound(f);
    intent(f, HOST, { type: "abortRound" });
    await f.flush();
    expect(f.view(HOST).lastRound?.end.kind).toBe("cancelled");
    f.clock.advance(10 * 600_000);
    await f.flush();
    expect(f.view(HOST).lastRound?.end.kind).toBe("cancelled");
    expect(r.participants).toHaveLength(4);
  });

  it("gives guests an estimate of the host clock despite local drift", async () => {
    const net = createMemoryNetwork();
    const hostClock = createManualClock(2_000_000);
    const host = await createHostSession({
      transport: net.createHost(HOST, "ABCDEF"),
      clock: hostClock,
      rng: createSeededRng(1),
      pool: LOCS,
      code: "ABCDEF",
      hostName: "Host",
    });
    const guestClock = createManualClock(1_000_000);
    const guest = await createGuestSession({
      transport: net.createGuest(pid(1), host.roomId),
      clock: guestClock,
      name: "Guest",
    });
    await net.flush();
    expect(guest.hostNow()).toBe(hostClock.now());
    guestClock.advance(5_000);
    expect(guest.hostNow()).toBe(hostClock.now() + 5_000);
  });
});

describe("dropped connections", () => {
  it("keeps a seat during the grace period and frees it afterwards", async () => {
    const f = await fixture(3, { graceMs: 5_000 });
    f.net.disconnect(pid(2));
    await f.flush();
    expect(f.view(HOST).players).toHaveLength(4);
    expect(f.view(HOST).players.map((p) => p.id)).toContain(pid(2));
    expect(f.sessions.get(HOST)?.getSnapshot().online).not.toContain(pid(2));

    f.clock.advance(4_999);
    await f.flush();
    expect(f.view(HOST).players.map((p) => p.id)).toContain(pid(2));

    f.clock.advance(1);
    await f.flush();
    expect(f.view(HOST).players.map((p) => p.id)).not.toContain(pid(2));
  });

  it("restarts the grace period when a flaky connection drops twice", async () => {
    const f = await fixture(3, { graceMs: 5_000 });
    f.net.disconnect(pid(2));
    await f.flush();
    f.clock.advance(4_000);
    f.net.reconnect(pid(2));
    await f.flush();
    f.net.disconnect(pid(2));
    await f.flush();

    // 6s since the first drop, but only 2s since the second one.
    f.clock.advance(2_000);
    await f.flush();
    expect(f.view(HOST).players.map((p) => p.id)).toContain(pid(2));

    f.clock.advance(3_000);
    await f.flush();
    expect(f.view(HOST).players.map((p) => p.id)).not.toContain(pid(2));
  });

  it("restores a returning player to the same seat with the same points", async () => {
    const f = await fixture(3, { graceMs: 5_000 });
    const r = await startRound(f);
    const civilian = r.participants.find(
      (id) => !r.spyIds.includes(id)
    ) as string;

    f.net.disconnect(civilian);
    await f.flush();
    f.clock.advance(4_000);
    f.net.reconnect(civilian);
    await f.flush();
    f.clock.advance(60_000);
    await f.flush();

    const view = f.view(civilian);
    expect(f.sessions.get(civilian)?.getSnapshot().status).toBe("joined");
    expect(view.phase).toBe("playing");
    expect(view.round?.role).toBe("civilian");
    expect(view.round?.location?.id).toBe(r.location.id);
    expect(f.view(HOST).players.map((p) => p.id)).toContain(civilian);
  });

  it("cancels the round when the spy stays away past the grace period", async () => {
    const f = await fixture(3, { graceMs: 5_000 });
    const r = await startRound(f);
    const spy = r.spyIds[0] as string;
    f.net.disconnect(spy);
    await f.flush();
    f.clock.advance(5_000);
    await f.flush();
    expect(f.view(HOST).lastRound?.end).toEqual({
      kind: "cancelled",
      reason: "spyLeft",
    });
  });

  it("marks guests as hostLost and recovers when the host returns", async () => {
    const f = await fixture(2);
    f.net.disconnect(HOST);
    await f.flush();
    for (const guest of f.guests) {
      expect(guest.getSnapshot().status).toBe("hostLost");
      expect(guest.getSnapshot().view).not.toBeNull();
    }

    f.net.reconnect(HOST);
    await f.flush();
    for (const guest of f.guests) {
      expect(guest.getSnapshot().status).toBe("joined");
    }
  });
});

describe("a guest only believes the verified host", () => {
  async function withFakeHost() {
    const net = createMemoryNetwork();
    const fakeHost = net.createHost("fake-host-1", "ROOM42");
    const identity = await fakeHost.ready;
    const guest = await createGuestSession({
      transport: net.createGuest(pid(1), identity.roomId),
      clock: createManualClock(),
      name: "Guest",
    });
    await net.flush();
    const state = (seq: number, rev: number, you = pid(1)) => ({
      v: 1,
      t: "state",
      seq,
      hostNow: 10,
      online: [],
      events: [],
      view: {
        code: "ROOM42",
        rev,
        you,
        hostId: "fake-host-1",
        settings: { spyCount: 1, roundMs: 600_000 },
        minPlayers: 3,
        players: [],
        phase: "lobby",
        round: null,
        vote: null,
        lastRound: null,
      },
    });
    return { net, fakeHost, guest, state };
  }

  it("ignores stale, misaddressed and malformed state", async () => {
    const { net, fakeHost, guest, state } = await withFakeHost();
    fakeHost.sendToGuest(pid(1), state(5, 2));
    await net.flush();
    expect(guest.getSnapshot().view?.rev).toBe(2);

    fakeHost.sendToGuest(pid(1), state(4, 1)); // older seq
    fakeHost.sendToGuest(pid(1), state(5, 9)); // duplicate seq
    fakeHost.sendToGuest(pid(1), state(6, 3, pid(2))); // someone else's view
    fakeHost.sendToGuest(pid(1), { ...state(7, 4), v: 2 }); // wrong version
    fakeHost.sendToGuest(pid(1), { t: "state" });
    await net.flush();
    expect(guest.getSnapshot().view?.rev).toBe(2);

    fakeHost.sendToGuest(pid(1), state(6, 3));
    await net.flush();
    expect(guest.getSnapshot().view?.rev).toBe(3);
  });

  it("stops listening after being kicked", async () => {
    const { net, fakeHost, guest, state } = await withFakeHost();
    fakeHost.sendToGuest(pid(1), state(1, 1));
    fakeHost.sendToGuest(pid(1), { v: 1, t: "kicked" });
    fakeHost.sendToGuest(pid(1), state(2, 2));
    await net.flush();
    expect(guest.getSnapshot().status).toBe("kicked");
    expect(guest.getSnapshot().view?.rev).toBe(1);
  });

  it("does not send intents before it has joined", async () => {
    const net = createMemoryNetwork();
    const guest = await createGuestSession({
      transport: net.createGuest(pid(1), "ROOM42~host-user-1"),
      clock: createManualClock(),
      name: "Guest",
    });
    guest.send({ type: "startRound" });
    await net.flush();
    expect(net.log).toEqual([]);
  });
});
