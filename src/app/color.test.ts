import { describe, expect, it } from "vitest";

import { contrastRatio, readableUnderWhite } from "./color";

describe("contrastRatio", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
    expect(contrastRatio("#fff", "#000")).toBeCloseTo(21, 5);
  });

  it("is symmetric", () => {
    expect(contrastRatio("#0162c8", "#dcddd8")).toBeCloseTo(
      contrastRatio("#dcddd8", "#0162c8"),
      10
    );
  });
});

describe("readableUnderWhite", () => {
  it("leaves already readable colours alone", () => {
    expect(readableUnderWhite("#0162c8")).toBe("#0162c8");
    expect(readableUnderWhite("#ca3e47")).toBe("#ca3e47");
  });

  it("darkens pale colours until white text reaches 4.5:1", () => {
    for (const pale of [
      "#55e7fc",
      "#ff72c0",
      "#f06966",
      "#ffff00",
      "#cccccc",
    ]) {
      const fixed = readableUnderWhite(pale);
      expect(contrastRatio("#ffffff", fixed), pale).toBeGreaterThanOrEqual(4.5);
      expect(fixed).not.toBe(pale);
    }
  });

  it("keeps the hue family (it is the same colour, just deeper)", () => {
    const cyan = readableUnderWhite("#55e7fc");
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(cyan.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r as number);
    expect(g).toBeGreaterThan(r as number);
  });

  it("never returns something that fails, whatever the input", () => {
    for (const color of ["#ffffff", "#fefefe", "#808080", "#00ff00"]) {
      expect(
        contrastRatio("#ffffff", readableUnderWhite(color))
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
