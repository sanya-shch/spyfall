import type { Rng } from "./rng";
import type { RoomCode } from "./types";

/** No 0/O or 1/I, so codes survive being read aloud or typed from a screen. */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;

const ROOM_CODE_RE = new RegExp(
  `^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`
);

export function generateRoomCode(rng: Rng): RoomCode {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET.charAt(rng.int(ROOM_CODE_ALPHABET.length));
  }
  return code;
}

/** Forgiving user input: case, spaces and dashes do not matter. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]+/g, "");
}

export const isValidRoomCode = (code: string): boolean =>
  ROOM_CODE_RE.test(code);

/**
 * Player ids are Trystero `userId`s: 22-char base64url strings that are
 * cryptographically bound to the sender, so they may start with `_` or `-`.
 * The pattern stays narrow and a few prototype-key names are rejected outright
 * as defence in depth (per-player data is never stored in plain objects anyway).
 */
const PLAYER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const RESERVED_IDS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

export const isValidPlayerId = (id: unknown): id is string =>
  typeof id === "string" && PLAYER_ID_RE.test(id) && !RESERVED_IDS.has(id);
