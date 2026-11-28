import { describe, expect, it } from "vitest";

import { formatClock } from "./format";
import { buildInviteUrl, isInviteId, parseInvite } from "./invite";
import { trysteroOptions } from "./live";
import { gameErrorText } from "./text";
import { GAME_ERRORS } from "../core";

const ID = "ABCDEF~9fX2kLm8pQr7vBn3wZy4xT";

describe("invite links", () => {
  it("round-trips a room id through a link", () => {
    const url = buildInviteUrl(ID, {
      origin: "https://sanya-shch.github.io",
      pathname: "/spyfall/",
    });
    expect(url).toBe(`https://sanya-shch.github.io/spyfall/#/join/${ID}`);
    expect(parseInvite(url)).toBe(ID);
  });

  it("accepts a bare id, whitespace and a link with trailing junk", () => {
    expect(parseInvite(`  ${ID}  `)).toBe(ID);
    expect(parseInvite(`http://x/#/join/${ID}?utm=1`)).toBe(ID);
    expect(parseInvite(`http://x/#/join/${encodeURIComponent(ID)}`)).toBe(ID);
  });

  it("rejects things that are not invites", () => {
    for (const bad of [
      "",
      "ABCDEF",
      "abcdef~9fX2kLm8pQr7vBn3wZy4xT",
      "ABCDE0~9fX2kLm8pQr7vBn3wZy4xT",
      "ABCDEF~short",
      "http://x/#/join/%E0%A4%A",
      "<script>alert(1)</script>",
    ]) {
      expect(parseInvite(bad), bad).toBeNull();
    }
    expect(isInviteId(ID)).toBe(true);
  });
});

describe("formatClock", () => {
  it("formats minutes and seconds and rounds up", () => {
    expect(formatClock(600_000)).toBe("10:00");
    expect(formatClock(59_001)).toBe("1:00");
    expect(formatClock(9_000)).toBe("0:09");
    expect(formatClock(1)).toBe("0:01");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-5)).toBe("0:00");
  });
});

describe("text", () => {
  it("has a message for every game error", () => {
    for (const code of GAME_ERRORS) {
      expect(gameErrorText[code].length, code).toBeGreaterThan(5);
    }
  });
});

describe("trysteroOptions", () => {
  it("is empty by default", () => {
    expect(trysteroOptions("", {})).toEqual({});
  });

  it("gives a throwaway identity with ?fresh", () => {
    expect(trysteroOptions("?fresh", {})).toEqual({ identity: "none" });
  });

  it("reads ICE servers and ignores malformed values", () => {
    const ice = [{ urls: "stun:example.org" }];
    expect(
      trysteroOptions("", { VITE_ICE_SERVERS: JSON.stringify(ice) })
    ).toEqual({ rtcConfig: { iceServers: ice } });
    expect(trysteroOptions("", { VITE_ICE_SERVERS: "{oops" })).toEqual({});
    expect(trysteroOptions("", { VITE_ICE_SERVERS: '{"a":1}' })).toEqual({});
  });
});
