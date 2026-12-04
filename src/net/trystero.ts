import type {
  GuestTransport,
  HostTransport,
  TransportError,
  TransportIdentity,
  Unsubscribe,
} from "./transport";

// Distinguishes our rooms from other apps on the shared public relays.
export const APP_ID = "sanya-shch/spyfall";

/**
 * The slice of Trystero (>= 0.27) this adapter relies on. Depending on a small
 * structural type keeps the rest of the app independent of the library and
 * lets the adapter be tested against a fake room.
 */
export interface RoomLike {
  readonly ready: Promise<void>;
  makeAction(
    namespace: string,
    config?: { roles?: string | readonly string[] }
  ): ActionLike;
  getSelf(): Promise<{ userId: string; roomId: string }>;
  onUserJoin(
    handler: (context: { userId: string }) => unknown,
    options?: { replay?: boolean }
  ): Unsubscribe;
  onUserLeave(handler: (context: { userId: string }) => unknown): Unsubscribe;
  onError(
    handler: (error: { code: string; message: string }) => unknown
  ): Unsubscribe;
  ban?(userId: string, options?: { reason?: string }): Promise<void>;
  leave(): Promise<void>;
}

export interface ActionLike {
  send(
    data: unknown,
    options?: { target?: string | string[] | null }
  ): Promise<void>;
  onMessage(
    handler: (
      data: unknown,
      context: { userId: string; roles: readonly string[] }
    ) => unknown
  ): Unsubscribe;
}

export interface TrysteroDeps {
  joinRoom(config: Record<string, unknown>, roomId: string): RoomLike;
  roles(options?: { selfAsAdmin?: boolean }): unknown;
}

export interface TrysteroOptions {
  readonly appId?: string;
  // Extra WebRTC config, e.g. TURN servers for strict NATs.
  readonly rtcConfig?: RTCConfiguration;
  readonly turnConfig?: readonly {
    urls: string | string[];
    username?: string;
    credential?: string;
  }[];
  // `"none"` gives every tab a fresh identity: handy to test with two tabs.
  readonly identity?: "local" | "none";
  // Custom Nostr relays (defaults to the library's public ones).
  readonly relayUrls?: readonly string[];
  readonly maxUsers?: number;
  // Injected for tests; defaults to the real library, loaded on demand.
  readonly deps?: TrysteroDeps;
}

// Messages are tiny JSON; anything bigger is dropped by the library.
const MAX_RECEIVE_BYTES = 64 * 1024;

const TO_HOST = "toHost";
const FROM_HOST = "fromHost";
const ADMIN = "admin";

async function loadDeps(options: TrysteroOptions): Promise<TrysteroDeps> {
  if (options.deps) return options.deps;
  // Loaded lazily so the lobby screen does not pay for the networking bundle.
  const lib = await import("trystero");
  // Single untyped boundary: the library's generics are much richer than the
  // `RoomLike` slice we use, so the cast lives here and nowhere else.
  return lib as unknown as TrysteroDeps;
}

function baseConfig(options: TrysteroOptions, plugin: unknown) {
  return {
    appId: options.appId ?? APP_ID,
    use: [plugin],
    maxUsers: options.maxUsers ?? 12,
    maxReceiveBytes: MAX_RECEIVE_BYTES,
    ...(options.identity ? { identity: options.identity } : {}),
    ...(options.rtcConfig ? { rtcConfig: options.rtcConfig } : {}),
    ...(options.turnConfig ? { turnConfig: options.turnConfig } : {}),
    ...(options.relayUrls?.length
      ? { relayConfig: { urls: [...options.relayUrls] } }
      : {}),
  };
}

function errorHandlers(room: RoomLike) {
  return (handler: (error: TransportError) => void): Unsubscribe =>
    room.onError((e) => handler({ code: e.code, message: e.message }));
}

const swallow = (promise: Promise<void>, report: (e: unknown) => void) =>
  void promise.catch(report);

/**
 * Host side. `roles({ selfAsAdmin: true })` appends the host's verified user
 * id to the room name, so guests that join the full room id can prove who the
 * host is from the invite link alone.
 */
export async function createTrysteroHostTransport(
  code: string,
  options: TrysteroOptions = {}
): Promise<HostTransport> {
  const deps = await loadDeps(options);
  const room = deps.joinRoom(
    baseConfig(options, deps.roles({ selfAsAdmin: true })),
    code
  );
  const self = await room.getSelf();
  const identity: TransportIdentity = {
    selfId: self.userId,
    roomId: self.roomId,
  };

  const toHost = room.makeAction(TO_HOST);
  // Only verified admins may write here, and every peer checks it too.
  const fromHost = room.makeAction(FROM_HOST, { roles: ADMIN });
  const errors = new Set<(error: TransportError) => void>();
  const report = (cause: unknown) => {
    const message = cause instanceof Error ? cause.message : String(cause);
    for (const handler of errors) handler({ code: "send-failed", message });
  };

  return {
    role: "host",
    ready: room.ready.then(() => identity),
    sendToGuest: (userId, message) =>
      fromHost.send(message, { target: userId }).catch(report),
    onGuestMessage: (handler) =>
      toHost.onMessage((data, context) => {
        if (context.userId !== identity.selfId) handler(context.userId, data);
      }),
    onGuestJoin: (handler) =>
      room.onUserJoin(({ userId }) => handler(userId), { replay: true }),
    onGuestLeave: (handler) =>
      room.onUserLeave(({ userId }) => handler(userId)),
    ban: (userId) => {
      if (room.ban) swallow(room.ban(userId, { reason: "kicked" }), report);
    },
    onError(handler) {
      errors.add(handler);
      const off = errorHandlers(room)(handler);
      return () => {
        errors.delete(handler);
        off();
      };
    },
    close: () => room.leave(),
  };
}

// Guest side: `roomId` is the full invite id, including the host's key.
export async function createTrysteroGuestTransport(
  roomId: string,
  options: TrysteroOptions = {}
): Promise<GuestTransport> {
  const separator = roomId.indexOf("~");
  const hostId = separator === -1 ? "" : roomId.slice(separator + 1);
  if (!hostId) throw new Error("invite id does not name a host");

  const deps = await loadDeps(options);
  const room = deps.joinRoom(baseConfig(options, deps.roles()), roomId);
  const self = await room.getSelf();
  const identity: TransportIdentity = { selfId: self.userId, roomId };

  const toHost = room.makeAction(TO_HOST);
  const fromHost = room.makeAction(FROM_HOST, { roles: ADMIN });
  const errors = new Set<(error: TransportError) => void>();
  const report = (cause: unknown) => {
    const message = cause instanceof Error ? cause.message : String(cause);
    for (const handler of errors) handler({ code: "send-failed", message });
  };

  return {
    role: "guest",
    hostId,
    ready: room.ready.then(() => identity),
    sendToHost: (message) =>
      toHost.send(message, { target: hostId }).catch(report),
    onHostMessage: (handler) =>
      fromHost.onMessage((data, context) => {
        // Belt and braces: the library enforces the role, we also pin the id.
        if (context.userId === hostId && context.roles.includes(ADMIN)) {
          handler(data);
        }
      }),
    onHostPresence(handler) {
      let online = false;
      const set = (next: boolean) => {
        if (next !== online) handler((online = next));
      };
      // Seed the current state so a late subscriber still gets one call.
      handler(false);
      const offJoin = room.onUserJoin(
        ({ userId }) => userId === hostId && set(true),
        { replay: true }
      );
      const offLeave = room.onUserLeave(
        ({ userId }) => userId === hostId && set(false)
      );
      return () => {
        offJoin();
        offLeave();
      };
    },
    onError(handler) {
      errors.add(handler);
      const off = errorHandlers(room)(handler);
      return () => {
        errors.delete(handler);
        off();
      };
    },
    close: () => room.leave(),
  };
}
