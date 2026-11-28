import { describe, expect, it } from "vitest";

import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  generateRoomCode,
  isValidPlayerId,
  isValidRoomCode,
  normalizeRoomCode,
} from "./ids";
import { createSeededRng } from "./rng";

describe("room codes", () => {
  it("generates valid, unambiguous codes", () => {
    const rng = createSeededRng(9);
    for (let i = 0; i < 500; i++) {
      const code = generateRoomCode(rng);
      expect(code).toHaveLength(ROOM_CODE_LENGTH);
      expect(isValidRoomCode(code)).toBe(true);
      expect(code).not.toMatch(/[01OI]/);
    }
  });

  it("has no ambiguous characters in the alphabet", () => {
    expect(ROOM_CODE_ALPHABET).not.toMatch(/[01OI]/);
    expect(new Set(ROOM_CODE_ALPHABET).size).toBe(ROOM_CODE_ALPHABET.length);
  });

  it("normalises user input", () => {
    expect(normalizeRoomCode(" abc-def ")).toBe("ABCDEF");
    expect(isValidRoomCode(normalizeRoomCode("k7m-2xq"))).toBe(true);
  });

  it("rejects malformed codes", () => {
    for (const bad of ["", "ABCDE", "ABCDEFG", "ABCDE0", "abcdef", "ABC DEF"]) {
      expect(isValidRoomCode(bad)).toBe(false);
    }
  });
});

describe("isValidPlayerId", () => {
  it("accepts uuid-like and Trystero base64url ids", () => {
    expect(isValidPlayerId("3f2b8c1e-9d4a-4e7b-8c11-0a1b2c3d4e5f")).toBe(true);
    expect(isValidPlayerId("player-1")).toBe(true);
    expect(isValidPlayerId("9fX2kLm8pQr7vBn3wZy4xT")).toBe(true);
    // base64url ids may legitimately start with "_" or "-".
    expect(isValidPlayerId("_fX2kLm8pQr7vBn3wZy4xT")).toBe(true);
    expect(isValidPlayerId("-fX2kLm8pQr7vBn3wZy4xT")).toBe(true);
  });

  it("rejects prototype keys, short ids and non-strings", () => {
    expect(isValidPlayerId("__proto__")).toBe(false);
    expect(isValidPlayerId("constructor")).toBe(false);
    expect(isValidPlayerId("prototype")).toBe(false);
    expect(isValidPlayerId("short")).toBe(false);
    expect(isValidPlayerId("a".repeat(65))).toBe(false);
    expect(isValidPlayerId("has space 1")).toBe(false);
    expect(isValidPlayerId("emoji-😀-id-xx")).toBe(false);
    expect(isValidPlayerId(42)).toBe(false);
    expect(isValidPlayerId(null)).toBe(false);
  });
});
