import { describe, expect, it } from "vitest";

import { nameKey, sanitizeName } from "./names";

describe("sanitizeName", () => {
  it("trims and collapses whitespace", () => {
    expect(sanitizeName("  Ann \n  Lee\t")).toBe("Ann Lee");
  });

  it("strips control, bidi-override and zero-width characters", () => {
    expect(sanitizeName("Bo\u202Eb")).toBe("Bob");
    expect(sanitizeName("A\u200Bda")).toBe("Ada");
    expect(sanitizeName("Zo\u0000e")).toBe("Zoe");
  });

  it("rejects empty and invisible-only names", () => {
    expect(sanitizeName("")).toBeNull();
    expect(sanitizeName("   ")).toBeNull();
    expect(sanitizeName("\u200B\u202E")).toBeNull();
  });

  it("limits length by code points, not UTF-16 units", () => {
    expect(sanitizeName("😀".repeat(15))).toBe("😀".repeat(15));
    expect(sanitizeName("😀".repeat(16))).toBeNull();
    expect(sanitizeName("a".repeat(16))).toBeNull();
  });

  it("rejects non-strings", () => {
    expect(sanitizeName(undefined)).toBeNull();
    expect(sanitizeName(7)).toBeNull();
    expect(sanitizeName({ toString: () => "x" })).toBeNull();
  });

  it("keeps Cyrillic names intact", () => {
    expect(sanitizeName("Саша")).toBe("Саша");
  });
});

describe("nameKey", () => {
  it("ignores case and compatibility forms", () => {
    expect(nameKey("SASHA")).toBe(nameKey("sasha"));
    expect(nameKey("ＳＡＳＨＡ")).toBe(nameKey("sasha"));
  });
});
