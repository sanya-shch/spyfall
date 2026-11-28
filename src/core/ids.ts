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
 * Player ids come from untrusted peers. The pattern is deliberately narrow:
 * it starts with an alphanumeric so `__proto__` and friends never match.
 */
const PLAYER_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

export const isValidPlayerId = (id: unknown): id is string =>
  typeof id === "string" && PLAYER_ID_RE.test(id);
