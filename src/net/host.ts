import {
  type Action,
  type Deal,
  type GameError,
  type GameEvent,
  type LocationRef,
  type PlayerId,
  type Rng,
  type RoomSettings,
  type RoomState,
  applyAction,
  createDeal,
  createRoom,
  projectFor,
} from "../core";
import type { Cancel, Clock } from "./clock";
import {
  GuestMessageSchema,
  type HostMessage,
  type Intent,
  PROTOCOL_VERSION,
} from "./protocol";
import { createTokenBucket, type TokenBucket } from "./rate-limit";
import {
  type Session,
  type SessionSnapshot,
  createStore,
  initialSnapshot,
} from "./session";
import type { HostTransport } from "./transport";

export interface HostSessionOptions {
  readonly transport: HostTransport;
  readonly clock: Clock;
  // Use a crypto RNG in production.
  readonly rng: Rng;
  readonly pool: readonly LocationRef[];
  readonly code: string;
  readonly hostName: string;
  readonly settings?: Partial<RoomSettings>;
  // Continue a room after a page reload instead of creating a new one. It must
  // already be valid (see `parseRoomState`) and belong to this host's identity.
  readonly initialState?: RoomState;
  // Called with every accepted state, e.g. to persist it.
  readonly onStateChange?: (state: RoomState) => void;
  // How long a dropped player keeps their seat before being removed.
  readonly graceMs?: number;
  // Per-guest message budget: burst size and sustained rate.
  readonly rateLimit?: { readonly burst: number; readonly perSecond: number };
}

export interface HostSession extends Session {
  // The authoritative state, secrets included. For tests and debugging only.
  getAuthoritativeState(): RoomState;
  readonly roomId: string;
}

const DEFAULT_GRACE_MS = 30_000;
// After a goodbye ("closed", "kicked") the connection must stay up for a
// moment: tearing it down in the same tick can drop the very message.
export const FAREWELL_MS = 250;
const DEFAULT_RATE = { burst: 40, perSecond: 20 } as const;

/**
 * The authority of a room. It is the only place that holds the full
 * `RoomState`: guests send intents, the host validates them with the pure
 * reducer and sends every player *their own* view. It also owns the round
 * clock, so a round ends exactly once and never depends on a guest's tab.
 *
 * Invariant: `state.hostId` is always the hosting transport's own id. The host
 * leaving the game ends the room instead of migrating the authority.
 */
export async function createHostSession(
  options: HostSessionOptions
): Promise<HostSession> {
  const { transport, clock, rng, pool } = options;
  const { selfId, roomId } = await transport.ready;
  const graceMs = options.graceMs ?? DEFAULT_GRACE_MS;
  const rate = options.rateLimit ?? DEFAULT_RATE;

  let state: RoomState;
  if (options.initialState) {
    if (options.initialState.hostId !== selfId) {
      throw new Error("cannot resume: this browser is not that room's host");
    }
    state = options.initialState;
  } else {
    const created = createRoom({
      code: options.code,
      hostId: selfId,
      hostName: options.hostName,
      ...(options.settings ? { settings: options.settings } : {}),
    });
    if (!created.ok) throw new Error(`cannot create room: ${created.error}`);
    state = created.state;
  }
  let seq = 0;
  let closed = false;
  let rejections = 0;

  const online = new Set<PlayerId>([selfId]);
  const buckets = new Map<string, TokenBucket>();
  const graceTimers = new Map<string, Cancel>();
  let phaseTimer: Cancel | null = null;

  const store = createStore({
    ...initialSnapshot,
    status: "joined",
    view: projectFor(state, selfId),
    online: [selfId],
  });

  const send = (to: string, message: HostMessage) =>
    void transport.sendToGuest(to, message);

  const isPlayer = (id: string) => state.players.some((p) => p.id === id);

  function stateMessage(to: string, events: readonly GameEvent[]): HostMessage {
    return {
      v: PROTOCOL_VERSION,
      t: "state",
      seq,
      hostNow: clock.now(),
      online: [...online].filter(isPlayer),
      view: projectFor(state, to),
      events: [...events],
    };
  }

  // Pushes the new state to everyone who is seated and connected.
  function publish(events: readonly GameEvent[] = []) {
    seq += 1;
    for (const id of online) {
      if (id !== selfId && isPlayer(id)) send(id, stateMessage(id, events));
    }
    const previous = store.get();
    store.set({
      view: projectFor(state, selfId),
      online: [...online].filter(isPlayer),
      events,
      eventSeq: events.length > 0 ? previous.eventSeq + 1 : previous.eventSeq,
    });
  }

  /**
   * One timer for whatever is time-bound right now: the round while playing,
   * the ballot box while voting. The host's own clock decides both, so neither
   * a missing spy nor a silent voter can stall the game.
   */
  function schedulePhaseTimer() {
    phaseTimer?.();
    phaseTimer = null;
    if (closed) return;

    const { stage } = state;
    let deadline: number;
    let action: "timeUp" | "closeVote";
    if (stage.phase === "playing" && stage.round.timer.status === "running") {
      deadline = stage.round.timer.deadlineAt;
      action = "timeUp";
    } else if (stage.phase === "voting") {
      deadline = stage.vote.deadlineAt;
      action = "closeVote";
    } else {
      return;
    }

    phaseTimer = clock.setTimeout(
      () => {
        phaseTimer = null;
        const error = apply({ type: action, by: selfId, at: clock.now() });
        // Timers may fire a hair early; try again for the remainder.
        if (error === "timeNotExpired") schedulePhaseTimer();
      },
      Math.max(0, deadline - clock.now())
    );
  }

  function apply(action: Action): GameError | null {
    const result = applyAction(state, action);
    if (!result.ok) return result.error;
    state = result.state;
    schedulePhaseTimer();
    options.onStateChange?.(state);
    publish(result.events);
    return null;
  }

  function makeDeal(): Deal {
    try {
      return createDeal({
        playerIds: state.players.map((p) => p.id),
        spyCount: state.settings.spyCount,
        pool,
        rng,
      });
    } catch {
      // Not enough players or an empty pool: let the reducer name the error.
      const fallback = pool[0] ?? { id: "none", title: "none" };
      return { spyIds: [], location: fallback, locationList: [fallback] };
    }
  }

  function toAction(by: PlayerId, intent: Intent, at: number): Action {
    switch (intent.type) {
      case "leave":
      case "abortRound":
        return { type: intent.type, by, at };
      case "kick":
        return { type: "kick", by, at, target: intent.target };
      case "updateSettings":
        return {
          type: "updateSettings",
          by,
          at,
          settings: {
            ...(intent.settings.spyCount !== undefined
              ? { spyCount: intent.settings.spyCount }
              : {}),
            ...(intent.settings.roundMs !== undefined
              ? { roundMs: intent.settings.roundMs }
              : {}),
          },
        };
      case "startRound":
        return { type: "startRound", by, at, deal: makeDeal() };
      case "accuse":
        return { type: "accuse", by, at, accusedId: intent.accusedId };
      case "castVote":
        return { type: "castVote", by, at, ballot: intent.ballot };
      case "guessLocation":
        return { type: "guessLocation", by, at, locationId: intent.locationId };
    }
  }

  function reject(to: PlayerId, error: GameError) {
    if (to === selfId) {
      rejections += 1;
      store.set({ rejection: { error, n: rejections } });
    } else {
      send(to, { v: PROTOCOL_VERSION, t: "rejected", error });
    }
  }

  function handleIntent(by: PlayerId, intent: Intent) {
    if (by === selfId && intent.type === "leave") {
      void close();
      return;
    }
    const error = apply(toAction(by, intent, clock.now()));
    if (error) return reject(by, error);

    if (intent.type === "leave") {
      send(by, { v: PROTOCOL_VERSION, t: "left" });
    } else if (intent.type === "kick") {
      const target = intent.target;
      void transport
        .sendToGuest(target, { v: PROTOCOL_VERSION, t: "kicked" })
        .then(() => clock.setTimeout(() => transport.ban(target), FAREWELL_MS));
    }
  }

  const bucketFor = (id: string) => {
    let bucket = buckets.get(id);
    if (!bucket) {
      bucket = createTokenBucket(clock, rate.burst, rate.perSecond);
      buckets.set(id, bucket);
    }
    return bucket;
  };

  // A player who is not connected keeps their seat for `graceMs`, then it
  // is freed.
  function startGrace(userId: string) {
    graceTimers.get(userId)?.();
    graceTimers.set(
      userId,
      clock.setTimeout(() => {
        graceTimers.delete(userId);
        if (!online.has(userId) && isPlayer(userId)) {
          apply({ type: "leave", by: userId, at: clock.now() });
        }
      }, graceMs)
    );
  }

  const unsubscribers = [
    transport.onGuestMessage((from, raw) => {
      if (closed || !bucketFor(from).take()) return;
      const parsed = GuestMessageSchema.safeParse(raw);
      if (!parsed.success) return;
      const message = parsed.data;

      switch (message.t) {
        case "ping":
          send(from, {
            v: PROTOCOL_VERSION,
            t: "pong",
            n: message.n,
            hostNow: clock.now(),
          });
          return;

        case "join": {
          const error = apply({
            type: "join",
            by: from,
            at: clock.now(),
            name: message.name,
          });
          if (error) return reject(from, error);
          // A rejoin changes nothing in the room, but the guest still needs
          // the current state, so answer explicitly.
          if (isPlayer(from)) send(from, stateMessage(from, []));
          return;
        }

        case "intent":
          handleIntent(from, message.intent);
          return;
      }
    }),

    transport.onGuestJoin((userId) => {
      online.add(userId);
      graceTimers.get(userId)?.();
      graceTimers.delete(userId);
      if (!closed && isPlayer(userId)) publish();
    }),

    transport.onGuestLeave((userId) => {
      online.delete(userId);
      buckets.delete(userId);
      if (closed || !isPlayer(userId)) return;
      publish();
      startGrace(userId);
    }),

    transport.onError((error) => {
      store.set({ error: `${error.code}: ${error.message}` });
    }),
  ];

  if (options.initialState) {
    // Resumed after a reload: nobody is connected yet. Whoever does not come
    // back within the grace period loses their seat, like any dropped player.
    schedulePhaseTimer();
    options.onStateChange?.(state);
    for (const player of state.players) {
      if (player.id !== selfId) startGrace(player.id);
    }
  }

  async function close() {
    if (closed) return;
    closed = true;
    const farewells = [...online]
      .filter((id) => id !== selfId)
      .map((id) =>
        transport.sendToGuest(id, { v: PROTOCOL_VERSION, t: "closed" })
      );
    phaseTimer?.();
    for (const cancel of graceTimers.values()) cancel();
    graceTimers.clear();
    for (const off of unsubscribers) off();
    store.set({ status: "closed" });
    // Let the goodbyes leave before the connection goes away.
    await Promise.allSettled(farewells);
    if (farewells.length > 0) {
      await new Promise<void>((resolve) =>
        clock.setTimeout(resolve, FAREWELL_MS)
      );
    }
    await transport.close();
  }

  return {
    roomId,
    getSnapshot: store.get,
    subscribe: store.subscribe,
    send: (intent) => {
      if (!closed) handleIntent(selfId, intent);
    },
    hostNow: () => clock.now(),
    getAuthoritativeState: () => state,
    close,
  };
}

export type { SessionSnapshot };
