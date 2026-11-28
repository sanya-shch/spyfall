import type { GameError, GameEvent, PlayerId, RoomView } from "../core";
import type { Intent } from "./protocol";
import type { Unsubscribe } from "./transport";

export type SessionStatus =
  /** Waiting for the transport or for the host to show up. */
  | "connecting"
  /** Host found, join request sent. */
  | "joining"
  | "joined"
  /** The host dropped; the last view is stale and a reconnect may follow. */
  | "hostLost"
  /** The host refused the join (see `rejection`). */
  | "rejected"
  | "kicked"
  | "left"
  | "closed"
  | "error";

export interface SessionSnapshot {
  readonly status: SessionStatus;
  readonly view: RoomView | null;
  /** Players with a live connection right now. */
  readonly online: readonly PlayerId[];
  /** Events of the latest update; `eventSeq` changes whenever they do. */
  readonly events: readonly GameEvent[];
  readonly eventSeq: number;
  /** Latest refused action. `n` increases so repeated errors still re-render. */
  readonly rejection: { readonly error: GameError; readonly n: number } | null;
  readonly error: string | null;
}

export const initialSnapshot: SessionSnapshot = {
  status: "connecting",
  view: null,
  online: [],
  events: [],
  eventSeq: 0,
  rejection: null,
  error: null,
};

/**
 * What the UI talks to. Host and guest sessions look identical to it, and the
 * shape matches React's `useSyncExternalStore` (subscribe + immutable snapshot).
 */
export interface Session {
  getSnapshot(): SessionSnapshot;
  subscribe(listener: () => void): Unsubscribe;
  send(intent: Intent): void;
  /** Best estimate of the host's clock, for rendering the round timer. */
  hostNow(): number;
  close(): Promise<void>;
}

/** Tiny observable store shared by both session kinds. */
export function createStore(initial: SessionSnapshot) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => snapshot,
    set(patch: Partial<SessionSnapshot>) {
      snapshot = { ...snapshot, ...patch };
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener: () => void): Unsubscribe {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
