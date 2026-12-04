import { z } from "zod";

import type { RoomState } from "../core";
import { parseRoomState } from "../net";
import { isInviteId } from "./invite";

const KEY = "spyfall:session";

// A saved game older than this is forgotten: the friends have long gone home.
export const MAX_AGE_MS = 3 * 60 * 60 * 1000;

export type SavedSession =
  | {
      readonly kind: "host";
      readonly savedAt: number;
      readonly state: RoomState;
    }
  | {
      readonly kind: "guest";
      readonly savedAt: number;
      readonly roomId: string;
      readonly name: string;
    };

const Envelope = z.discriminatedUnion("kind", [
  z.strictObject({
    v: z.literal(1),
    kind: z.literal("host"),
    savedAt: z.number(),
    state: z.unknown(),
  }),
  z.strictObject({
    v: z.literal(1),
    kind: z.literal("guest"),
    savedAt: z.number(),
    roomId: z.string().refine(isInviteId),
    name: z.string().min(1).max(64),
  }),
]);

// localStorage can throw (private mode, quota): saving is best effort.
const write = (value: unknown) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    /* ignore */
  }
};

export function clearSaved(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function saveHost(state: RoomState, now = Date.now()): void {
  write({ v: 1, kind: "host", savedAt: now, state });
}

export function saveGuest(
  roomId: string,
  name: string,
  now = Date.now()
): void {
  write({ v: 1, kind: "guest", savedAt: now, roomId, name });
}

// The saved game, if there is a usable one. Anything stale, malformed or
// tampered with is dropped (and erased) rather than trusted.
export function loadSaved(now = Date.now()): SavedSession | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;

  const discard = () => {
    clearSaved();
    return null;
  };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return discard();
  }
  const parsed = Envelope.safeParse(json);
  if (!parsed.success) return discard();
  const saved = parsed.data;
  if (now - saved.savedAt > MAX_AGE_MS || saved.savedAt > now + 60_000) {
    return discard();
  }

  if (saved.kind === "guest") {
    return {
      kind: "guest",
      savedAt: saved.savedAt,
      roomId: saved.roomId,
      name: saved.name,
    };
  }
  const state = parseRoomState(saved.state);
  return state ? { kind: "host", savedAt: saved.savedAt, state } : discard();
}

export const roomCodeOf = (saved: SavedSession): string =>
  saved.kind === "host" ? saved.state.code : (saved.roomId.split("~")[0] ?? "");
