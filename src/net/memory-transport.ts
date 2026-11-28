import type {
  GuestTransport,
  HostTransport,
  TransportError,
  Unsubscribe,
} from "./transport";

export interface WireLogEntry {
  readonly from: string;
  readonly to: string;
  readonly message: unknown;
}

type Handler<A extends unknown[]> = (...args: A) => void;

class Handlers<A extends unknown[]> {
  private readonly set = new Set<Handler<A>>();
  add(handler: Handler<A>): Unsubscribe {
    this.set.add(handler);
    return () => void this.set.delete(handler);
  }
  emit(...args: A) {
    for (const handler of [...this.set]) handler(...args);
  }
}

interface Node {
  readonly id: string;
  connected: boolean;
  readonly errors: Handlers<[TransportError]>;
}

interface HostNode extends Node {
  readonly role: "host";
  readonly guestMessage: Handlers<[string, unknown]>;
  readonly guestJoin: Handlers<[string]>;
  readonly guestLeave: Handlers<[string]>;
}

interface GuestNode extends Node {
  readonly role: "guest";
  readonly hostMessage: Handlers<[unknown]>;
  readonly hostPresence: Handlers<[boolean]>;
}

/**
 * In-process network with the same guarantees as the real one: per-pair FIFO,
 * asynchronous delivery, JSON-only payloads (every message is cloned through
 * JSON, so shared references or non-serialisable data cannot sneak through)
 * and drops, reconnects and bans on demand.
 */
export function createMemoryNetwork() {
  let host: HostNode | null = null;
  const guests = new Map<string, GuestNode>();
  const banned = new Set<string>();
  const log: WireLogEntry[] = [];
  const queue: (() => void)[] = [];
  let scheduled = false;

  const drain = () => {
    scheduled = false;
    for (let task = queue.shift(); task; task = queue.shift()) task();
  };
  const enqueue = (task: () => void) => {
    queue.push(task);
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(drain);
    }
  };
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  const live = (guest: GuestNode) => guest.connected && !banned.has(guest.id);

  function connectGuest(guest: GuestNode) {
    if (banned.has(guest.id)) {
      guest.connected = false;
      enqueue(() =>
        guest.errors.emit({ code: "banned", message: "banned by the host" })
      );
      return;
    }
    guest.connected = true;
    if (host?.connected) {
      const h = host;
      enqueue(() => {
        h.guestJoin.emit(guest.id);
        guest.hostPresence.emit(true);
      });
    }
  }

  const network = {
    log,

    createHost(userId: string, code = "ROOM42"): HostTransport {
      const node: HostNode = {
        id: userId,
        role: "host",
        connected: true,
        errors: new Handlers(),
        guestMessage: new Handlers(),
        guestJoin: new Handlers(),
        guestLeave: new Handlers(),
      };
      host = node;
      const roomId = `${code}~${userId}`;
      enqueue(() => {
        for (const guest of guests.values()) {
          if (!live(guest)) continue;
          node.guestJoin.emit(guest.id);
          guest.hostPresence.emit(true);
        }
      });
      return {
        role: "host",
        ready: Promise.resolve({ selfId: userId, roomId }),
        sendToGuest(to, message) {
          const guest = guests.get(to);
          if (!node.connected || !guest || !live(guest)) return;
          const payload = clone(message);
          log.push({ from: userId, to, message: payload });
          // Data written before a close still arrives, like a graceful TCP close.
          enqueue(() => guest.hostMessage.emit(payload));
        },
        onGuestMessage: (h) => node.guestMessage.add(h),
        onGuestJoin(h) {
          const unsubscribe = node.guestJoin.add(h);
          for (const guest of guests.values()) {
            if (live(guest) && node.connected) enqueue(() => h(guest.id));
          }
          return unsubscribe;
        },
        onGuestLeave: (h) => node.guestLeave.add(h),
        ban(target) {
          banned.add(target);
          const guest = guests.get(target);
          if (guest?.connected) network.disconnect(target);
        },
        onError: (h) => node.errors.add(h),
        async close() {
          network.disconnect(userId);
          host = null;
        },
      };
    },

    createGuest(userId: string, roomId: string): GuestTransport {
      const hostId = roomId.slice(roomId.indexOf("~") + 1);
      const node: GuestNode = {
        id: userId,
        role: "guest",
        connected: false,
        errors: new Handlers(),
        hostMessage: new Handlers(),
        hostPresence: new Handlers(),
      };
      guests.set(userId, node);
      connectGuest(node);
      return {
        role: "guest",
        hostId,
        ready: Promise.resolve({ selfId: userId, roomId }),
        sendToHost(message) {
          const target = host;
          if (!target?.connected || !live(node)) return;
          const payload = clone(message);
          log.push({ from: userId, to: target.id, message: payload });
          enqueue(() => target.guestMessage.emit(userId, payload));
        },
        onHostMessage: (h) => node.hostMessage.add(h),
        onHostPresence(h) {
          const unsubscribe = node.hostPresence.add(h);
          enqueue(() => h(Boolean(host?.connected) && live(node)));
          return unsubscribe;
        },
        onError: (h) => node.errors.add(h),
        async close() {
          network.disconnect(userId);
          guests.delete(userId);
        },
      };
    },

    /** Simulates a dropped connection for a host or a guest. */
    disconnect(userId: string) {
      if (host?.id === userId) {
        if (!host.connected) return;
        host.connected = false;
        for (const guest of guests.values()) {
          if (live(guest)) enqueue(() => guest.hostPresence.emit(false));
        }
        return;
      }
      const guest = guests.get(userId);
      if (!guest?.connected) return;
      guest.connected = false;
      if (host?.connected) {
        const h = host;
        enqueue(() => h.guestLeave.emit(userId));
      }
    },

    reconnect(userId: string) {
      if (host?.id === userId) {
        if (host.connected) return;
        host.connected = true;
        const h = host;
        enqueue(() => {
          for (const guest of guests.values()) {
            if (!live(guest)) continue;
            h.guestJoin.emit(guest.id);
            guest.hostPresence.emit(true);
          }
        });
        return;
      }
      const guest = guests.get(userId);
      if (guest && !guest.connected) connectGuest(guest);
    },

    /** Resolves once every queued delivery (and what it triggers) is done. */
    flush: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
  };

  return network;
}

export type MemoryNetwork = ReturnType<typeof createMemoryNetwork>;
