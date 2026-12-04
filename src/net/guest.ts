import type { Cancel, Clock } from "./clock";
import { createClockSync } from "./clock-sync";
import {
  HostMessageSchema,
  type HostMessage,
  type Intent,
  PROTOCOL_VERSION,
} from "./protocol";
import {
  type Session,
  type SessionStatus,
  createStore,
  initialSnapshot,
} from "./session";
import type { GuestTransport } from "./transport";

export interface GuestSessionOptions {
  readonly transport: GuestTransport;
  readonly clock: Clock;
  readonly name: string;
  readonly pingEveryMs?: number;
}

export interface GuestSession extends Session {
  // (Re)sends the join request, e.g. with a different name after `nameTaken`.
  join(name: string): void;
}

// Statuses after which the host will not talk to us again.
const TERMINAL: ReadonlySet<SessionStatus> = new Set([
  "rejected",
  "kicked",
  "left",
  "closed",
]);

/**
 * A guest never owns game state: it renders the view the host sends and turns
 * button presses into intents. It only trusts messages the transport has
 * verified come from the room's host.
 */
export async function createGuestSession(
  options: GuestSessionOptions
): Promise<GuestSession> {
  const { transport, clock } = options;
  const pingEveryMs = options.pingEveryMs ?? 10_000;
  const { selfId } = await transport.ready;

  const store = createStore(initialSnapshot);
  const sync = createClockSync();
  const pings = new Map<number, number>();

  let name = options.name;
  let hostOnline = false;
  let lastSeq = -1;
  let pingCount = 0;
  let rejections = 0;
  let pingTimer: Cancel | null = null;
  let closed = false;

  const setStatus = (status: SessionStatus, extra = {}) =>
    store.set({ status, ...extra });
  const isTerminal = () => TERMINAL.has(store.get().status);

  // Sends still in flight, so `close()` can let a final "leave" go out first.
  const pending = new Set<Promise<void>>();
  const post = (message: unknown) => {
    const p = transport.sendToHost(message).finally(() => pending.delete(p));
    pending.add(p);
  };

  const sendJoin = () => post({ v: PROTOCOL_VERSION, t: "join", name });

  function ping() {
    if (closed || !hostOnline) return;
    const n = pingCount++;
    pings.set(n, clock.now());
    post({ v: PROTOCOL_VERSION, t: "ping", n });
    pingTimer?.();
    pingTimer = clock.setTimeout(ping, pingEveryMs);
  }

  function onHostMessage(message: HostMessage) {
    switch (message.t) {
      case "state": {
        if (isTerminal() || message.seq <= lastSeq) return;
        if (message.view.you !== selfId) return;
        lastSeq = message.seq;
        sync.addRough(message.hostNow, clock.now());
        const previous = store.get();
        store.set({
          status: "joined",
          view: message.view,
          online: message.online,
          events: message.events,
          eventSeq:
            message.events.length > 0
              ? previous.eventSeq + 1
              : previous.eventSeq,
        });
        return;
      }

      case "rejected": {
        rejections += 1;
        const rejection = { error: message.error, n: rejections };
        // A refusal before we ever got a view means the join itself failed.
        if (store.get().view === null) setStatus("rejected", { rejection });
        else store.set({ rejection });
        return;
      }

      case "pong": {
        const sentAt = pings.get(message.n);
        pings.delete(message.n);
        if (sentAt !== undefined) {
          sync.addSample(sentAt, clock.now(), message.hostNow);
        }
        return;
      }

      case "kicked":
        return setStatus("kicked");
      case "left":
        return setStatus("left");
      case "closed":
        return setStatus("closed");
    }
  }

  const unsubscribers = [
    transport.onHostMessage((raw) => {
      const parsed = HostMessageSchema.safeParse(raw);
      if (parsed.success) onHostMessage(parsed.data);
    }),

    transport.onHostPresence((online) => {
      if (closed) return;
      hostOnline = online;
      if (online) {
        lastSeq = -1;
        if (!isTerminal()) {
          if (store.get().view === null) setStatus("joining");
          sendJoin();
          ping();
        }
      } else if (!isTerminal()) {
        pingTimer?.();
        setStatus(store.get().view === null ? "connecting" : "hostLost");
      }
    }),

    transport.onError((error) => {
      store.set({ error: `${error.code}: ${error.message}` });
      if (error.code === "banned" || error.code === "room-full") {
        setStatus(error.code === "banned" ? "kicked" : "rejected");
      }
    }),
  ];

  return {
    getSnapshot: store.get,
    subscribe: store.subscribe,
    send(intent: Intent) {
      if (store.get().status === "joined") {
        post({ v: PROTOCOL_VERSION, t: "intent", intent });
      }
    },
    join(next: string) {
      name = next;
      if (store.get().status === "rejected") {
        store.set({ rejection: null, status: "joining" });
      }
      if (hostOnline) sendJoin();
    },
    hostNow: () => sync.hostNow(clock.now()),
    async close() {
      if (closed) return;
      closed = true;
      pingTimer?.();
      for (const off of unsubscribers) off();
      await Promise.allSettled([...pending]);
      await transport.close();
    },
  };
}
