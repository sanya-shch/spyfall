import { describe, expect, it } from "vitest";

import { createSeededRng } from "../core";
import { LOCS, T0, pid } from "../core/testing";
import { createManualClock } from "./clock";
import { createGuestSession } from "./guest";
import { FAREWELL_MS, createHostSession } from "./host";
import type { GuestTransport, HostTransport } from "./transport";

// A transport that records the order of events and delivers sends late.
function recordingHost(
  log: string[],
  sendDelayMs: number,
  inbox: { handler?: (from: string, message: unknown) => void } = {}
): HostTransport {
  return {
    role: "host",
    ready: Promise.resolve({ selfId: pid(0), roomId: "ABCDEF~player-0" }),
    sendToGuest: (to, message) =>
      new Promise<void>((resolve) =>
        setTimeout(() => {
          log.push(`sent ${(message as { t: string }).t} to ${to}`);
          resolve();
        }, sendDelayMs)
      ),
    onGuestMessage(handler) {
      inbox.handler = handler;
      return () => undefined;
    },
    onGuestJoin(handler) {
      queueMicrotask(() => handler(pid(1)));
      return () => undefined;
    },
    onGuestLeave: () => () => undefined,
    ban: (id) => void log.push(`ban ${id}`),
    onError: () => () => undefined,
    close: async () => void log.push("transport closed"),
  };
}

describe("goodbyes", () => {
  it("the host lets its farewell leave before it drops the connection", async () => {
    const log: string[] = [];
    const clock = createManualClock(T0);
    const host = await createHostSession({
      transport: recordingHost(log, 40),
      clock,
      rng: createSeededRng(1),
      pool: LOCS,
      code: "ABCDEF",
      hostName: "Host",
    });
    await new Promise((r) => setTimeout(r, 5)); // the guest connects

    const closing = host.close();
    // Time passes before the send completes: it must not hurry the shutdown.
    clock.advance(FAREWELL_MS * 4);
    await new Promise((r) => setTimeout(r, 120)); // the send completed...
    expect(log).toEqual(["sent closed to player-1"]);
    expect(host.getSnapshot().status).toBe("closed");

    clock.advance(FAREWELL_MS - 1); // ...but the connection stays up a moment
    await Promise.resolve();
    expect(log).not.toContain("transport closed");
    clock.advance(1);
    await closing;
    expect(log).toEqual(["sent closed to player-1", "transport closed"]);
  });

  it("closes at once when nobody is connected", async () => {
    const log: string[] = [];
    const transport = recordingHost(log, 0);
    transport.onGuestJoin = () => () => undefined; // nobody ever joins
    const host = await createHostSession({
      transport,
      clock: createManualClock(T0),
      rng: createSeededRng(1),
      pool: LOCS,
      code: "ABCDEF",
      hostName: "Host",
    });
    await host.close();
    expect(log).toEqual(["transport closed"]);
  });

  it("the host bans a kicked player only after the goodbye and a short grace", async () => {
    const log: string[] = [];
    const inbox: Parameters<typeof recordingHost>[2] = {};
    const clock = createManualClock(T0);
    const host = await createHostSession({
      transport: recordingHost(log, 20, inbox),
      clock,
      rng: createSeededRng(1),
      pool: LOCS,
      code: "ABCDEF",
      hostName: "Host",
    });
    await new Promise((r) => setTimeout(r, 5));
    inbox.handler?.(pid(1), { v: 1, t: "join", name: "Gus" }); // seat a guest
    await new Promise((r) => setTimeout(r, 60));
    log.length = 0;

    host.send({ type: "kick", target: pid(1) });
    await new Promise((r) => setTimeout(r, 60)); // the goodbye is out...
    expect(log).toEqual(["sent kicked to player-1"]);

    clock.advance(FAREWELL_MS - 1); // ...but the ban waits a moment
    expect(log).not.toContain("ban player-1");
    clock.advance(1);
    expect(log).toEqual(["sent kicked to player-1", "ban player-1"]);
  });

  it("a guest lets its last message go out before it closes", async () => {
    const log: string[] = [];
    let deliver: (message: unknown) => void = () => undefined;
    let releaseLeave: () => void = () => undefined;
    const transport: GuestTransport = {
      role: "guest",
      hostId: "player-0",
      ready: Promise.resolve({ selfId: pid(1), roomId: "ABCDEF~player-0" }),
      sendToHost: (message) =>
        new Promise<void>((resolve) => {
          const { t, intent } = message as {
            t: string;
            intent?: { type: string };
          };
          if (t === "intent" && intent?.type === "leave") {
            releaseLeave = () => {
              log.push("leave sent");
              resolve();
            };
          } else resolve();
        }),
      onHostMessage(handler) {
        deliver = handler;
        return () => undefined;
      },
      onHostPresence(handler) {
        queueMicrotask(() => handler(true));
        return () => undefined;
      },
      onError: () => () => undefined,
      close: async () => void log.push("transport closed"),
    };
    const guest = await createGuestSession({
      transport,
      clock: createManualClock(T0),
      name: "Gus",
    });
    // The host accepts us, which is when intents start to be sent.
    deliver({
      v: 1,
      t: "state",
      seq: 1,
      hostNow: T0,
      online: [],
      events: [],
      view: {
        code: "ABCDEF",
        rev: 1,
        you: pid(1),
        phase: "lobby",
        players: [],
      },
    });
    expect(guest.getSnapshot().status).toBe("joined");

    guest.send({ type: "leave" });
    const closing = guest.close();
    await new Promise((r) => setTimeout(r, 30));
    expect(log).toEqual([]); // still waiting for the goodbye to leave

    releaseLeave();
    await closing;
    expect(log).toEqual(["leave sent", "transport closed"]);
  });
});
