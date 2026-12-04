import { describe, expect, it } from "vitest";

import { createSeededRng } from "../core";
import { LOCS } from "../core/testing";
import { createManualClock } from "./clock";
import { createGuestSession } from "./guest";
import { FAREWELL_MS, createHostSession } from "./host";
import {
  type ActionLike,
  type RoomLike,
  type TrysteroDeps,
  APP_ID,
  createTrysteroGuestTransport,
  createTrysteroHostTransport,
} from "./trystero";

/**
 * A small in-process stand-in for Trystero's room API that models the parts
 * the adapter depends on: verified user ids, the `admin` role that
 * `selfAsAdmin` grants, role-restricted actions and presence replay.
 */
function createFakeTrystero() {
  interface FakeRoom extends RoomLike {
    readonly userId: string;
    readonly fullId: string;
    readonly isAdmin: boolean;
    readonly actions: Map<string, FakeAction>;
    readonly bans: string[];
    receive(
      ns: string,
      data: unknown,
      ctx: { userId: string; roles: string[] }
    ): void;
  }
  interface FakeAction extends ActionLike {
    handlers: Set<
      (
        data: unknown,
        ctx: { userId: string; roles: readonly string[] }
      ) => unknown
    >;
  }

  const rooms = new Map<string, FakeRoom[]>();
  const configs: Record<string, unknown>[] = [];
  const actionConfigs: { ns: string; roles: unknown }[] = [];
  let counter = 0;

  const deps: TrysteroDeps = {
    roles: (options) => ({ plugin: "roles", ...options }),
    joinRoom(config, roomId) {
      configs.push(config);
      counter += 1;
      const userId = `${counter === 1 ? "HostUser" : "GuestUser"}${String(counter).padStart(8, "0")}`;
      const selfAsAdmin =
        (config.use as { selfAsAdmin?: boolean }[])[0]?.selfAsAdmin === true;
      const fullId = selfAsAdmin ? `${roomId}~${userId}` : roomId;
      const adminId = fullId.includes("~")
        ? fullId.slice(fullId.indexOf("~") + 1)
        : null;

      const joinHandlers = new Set<(c: { userId: string }) => unknown>();
      const leaveHandlers = new Set<(c: { userId: string }) => unknown>();
      const errorHandlers = new Set<
        (e: { code: string; message: string }) => unknown
      >();
      const actions = new Map<string, FakeAction>();
      const bans: string[] = [];
      const peers = () => (rooms.get(fullId) ?? []).filter((r) => r !== room);

      const room: FakeRoom = {
        userId,
        fullId,
        isAdmin: userId === adminId,
        actions,
        bans,
        ready: Promise.resolve(),
        getSelf: async () => ({ userId, roomId: fullId }),
        makeAction(ns, actionConfig) {
          const required = actionConfig?.roles;
          actionConfigs.push({ ns, roles: required });
          const handlers: FakeAction["handlers"] = new Set();
          const action: FakeAction = {
            handlers,
            async send(data, options) {
              if (required && !room.isAdmin) throw new Error("role required");
              const target = options?.target;
              const wire = JSON.parse(JSON.stringify(data)) as unknown;
              for (const peer of peers()) {
                if (target && target !== peer.userId) continue;
                queueMicrotask(() =>
                  peer.receive(ns, wire, {
                    userId,
                    roles: room.isAdmin ? ["admin"] : [],
                  })
                );
              }
            },
            onMessage(handler) {
              handlers.add(handler);
              return () => void handlers.delete(handler);
            },
          };
          actions.set(ns, action);
          return action;
        },
        onUserJoin(handler, options) {
          joinHandlers.add(handler);
          if (options?.replay)
            for (const p of peers())
              queueMicrotask(() => handler({ userId: p.userId }));
          return () => void joinHandlers.delete(handler);
        },
        onUserLeave(handler) {
          leaveHandlers.add(handler);
          return () => void leaveHandlers.delete(handler);
        },
        onError(handler) {
          errorHandlers.add(handler);
          return () => void errorHandlers.delete(handler);
        },
        async ban(target) {
          bans.push(target);
        },
        async leave() {
          rooms.set(
            fullId,
            (rooms.get(fullId) ?? []).filter((r) => r !== room)
          );
          for (const p of peers()) {
            const asRoom = p as unknown as { notifyLeave(id: string): void };
            asRoom.notifyLeave(userId);
          }
        },
        receive(ns, data, ctx) {
          for (const handler of actions.get(ns)?.handlers ?? [])
            handler(data, ctx);
        },
      };
      Object.assign(room, {
        notifyJoin: (id: string) =>
          joinHandlers.forEach((h) => h({ userId: id })),
        notifyLeave: (id: string) =>
          leaveHandlers.forEach((h) => h({ userId: id })),
      });

      const existing = rooms.get(fullId) ?? [];
      rooms.set(fullId, [...existing, room]);
      for (const p of existing) {
        queueMicrotask(() =>
          (p as unknown as { notifyJoin(id: string): void }).notifyJoin(userId)
        );
      }
      return room;
    },
  };

  return { deps, configs, actionConfigs, rooms };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function playground() {
  const fake = createFakeTrystero();
  const clock = createManualClock();
  const hostTransport = await createTrysteroHostTransport("ABCDEF", {
    deps: fake.deps,
    rtcConfig: { iceServers: [{ urls: "stun:example.org" }] },
  });
  const host = await createHostSession({
    transport: hostTransport,
    clock,
    rng: createSeededRng(3),
    pool: LOCS,
    code: "ABCDEF",
    hostName: "Host",
  });
  const joinGuest = async (name: string) =>
    createGuestSession({
      transport: await createTrysteroGuestTransport(host.roomId, {
        deps: fake.deps,
      }),
      clock: createManualClock(clock.now()),
      name,
    });
  return { fake, clock, host, hostTransport, joinGuest };
}

describe("Trystero adapter", () => {
  it("pins the host in the room id and configures the room", async () => {
    const { fake, host } = await playground();
    expect(host.roomId).toMatch(/^ABCDEF~HostUser\d+$/);

    const config = fake.configs[0] as Record<string, unknown>;
    expect(config).toMatchObject({
      appId: APP_ID,
      maxUsers: 12,
      maxReceiveBytes: 64 * 1024,
      rtcConfig: { iceServers: [{ urls: "stun:example.org" }] },
    });
    expect(config.use).toEqual([{ plugin: "roles", selfAsAdmin: true }]);
  });

  it("guests join with the roles plugin but not as admins", async () => {
    const { fake, host } = await playground();
    await createTrysteroGuestTransport(host.roomId, {
      deps: fake.deps,
      identity: "none",
    });
    const config = fake.configs[1] as Record<string, unknown>;
    expect(config.use).toEqual([{ plugin: "roles" }]);
    expect(config.identity).toBe("none");
  });

  it("rejects an invite id that does not name a host", async () => {
    const { fake } = await playground();
    await expect(
      createTrysteroGuestTransport("ABCDEF", { deps: fake.deps })
    ).rejects.toThrow(/host/);
  });

  it("plays a round through host and guest sessions", async () => {
    const { host, joinGuest } = await playground();
    const guests = [
      await joinGuest("Ann"),
      await joinGuest("Bo"),
      await joinGuest("Cy"),
    ];
    await flush();

    for (const guest of guests)
      expect(guest.getSnapshot().status).toBe("joined");
    expect(host.getSnapshot().view?.players.map((p) => p.name)).toEqual([
      "Host",
      "Ann",
      "Bo",
      "Cy",
    ]);

    host.send({ type: "startRound" });
    await flush();
    const state = host.getAuthoritativeState();
    if (state.stage.phase === "lobby") throw new Error("round did not start");
    const [spy] = state.stage.round.spyIds;
    const roles = guests.map((g) => g.getSnapshot().view?.round?.role);
    expect(
      roles.filter((r) => r === "spy").length + (spy === state.hostId ? 1 : 0)
    ).toBe(1);
    for (const guest of guests) {
      const view = guest.getSnapshot().view;
      expect(view?.round?.location !== null).toBe(
        view?.round?.role === "civilian"
      );
    }
  });

  it("a guest cannot impersonate the host on the state channel", async () => {
    const { fake, host, joinGuest } = await playground();
    const victim = await joinGuest("Victim");
    await flush();
    const rev = victim.getSnapshot().view?.rev;

    const rogueTransport = await createTrysteroGuestTransport(host.roomId, {
      deps: fake.deps,
    });
    const rogueRoom = fake.rooms
      .get(host.roomId)
      ?.find((r) => r.userId.startsWith("GuestUser0000000" + "3"));
    expect(rogueRoom).toBeDefined();

    // 1. The library refuses a non-admin write on the host-only channel.
    const channel = rogueRoom?.actions.get("fromHost");
    await expect(channel?.send({ v: 1, t: "closed" })).rejects.toThrow();

    // 2. Even a forged delivery is dropped: wrong sender id and no admin role.
    const victimRoom = fake.rooms
      .get(host.roomId)
      ?.find((r) => r.userId.startsWith("GuestUser0000000" + "2"));
    victimRoom?.receive(
      "fromHost",
      { v: 1, t: "closed" },
      { userId: rogueRoom?.userId ?? "", roles: [] }
    );
    victimRoom?.receive(
      "fromHost",
      { v: 1, t: "closed" },
      { userId: rogueRoom?.userId ?? "", roles: ["admin"] }
    );
    await flush();
    expect(victim.getSnapshot().status).toBe("joined");
    expect(victim.getSnapshot().view?.rev).toBe(rev);
    void rogueTransport;
  });

  it("declares the state channel admin-only on both sides, and the intent channel open", async () => {
    const { fake, host, joinGuest } = await playground();
    await joinGuest("Ann");
    const byChannel = (ns: string) =>
      fake.actionConfigs.filter((c) => c.ns === ns).map((c) => c.roles);
    expect(byChannel("fromHost")).toEqual(["admin", "admin"]);
    expect(byChannel("toHost")).toEqual([undefined, undefined]);
    void host;
  });

  it("drops host-channel messages that lack the admin role even from the host id", async () => {
    const { fake, host, joinGuest } = await playground();
    const victim = await joinGuest("Victim");
    await flush();
    const hostId = host.getSnapshot().view?.you ?? "";
    const victimRoom = fake.rooms
      .get(host.roomId)
      ?.find((r) => r.userId.startsWith("GuestUser"));
    victimRoom?.receive(
      "fromHost",
      { v: 1, t: "closed" },
      { userId: hostId, roles: [] }
    );
    await flush();
    expect(victim.getSnapshot().status).toBe("joined");
  });

  it("bans through the library when the host kicks someone", async () => {
    const { fake, clock, host, joinGuest } = await playground();
    const guest = await joinGuest("Ann");
    await flush();
    const target = guest.getSnapshot().view?.you ?? "";
    host.send({ type: "kick", target });
    await flush();
    clock.advance(FAREWELL_MS);
    await flush();
    expect(guest.getSnapshot().status).toBe("kicked");
    expect(fake.rooms.get(host.roomId)?.[0]?.bans).toEqual([target]);
  });

  it("reports guests leaving the room as a lost connection", async () => {
    const { fake, host, joinGuest } = await playground();
    const guest = await joinGuest("Ann");
    await flush();
    const room = fake.rooms
      .get(host.roomId)
      ?.find((r) => r.userId.startsWith("GuestUser"));
    await room?.leave();
    await flush();
    expect(host.getSnapshot().online).toEqual([
      host.getSnapshot().view?.hostId,
    ]);
    void guest;
  });
});
