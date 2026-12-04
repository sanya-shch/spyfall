import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

describe("bundled assets", () => {
  const svgs = walk("src").filter((f) => f.endsWith(".svg"));

  it("finds the icons it is supposed to guard", () => {
    expect(svgs.length).toBeGreaterThanOrEqual(7);
  });

  it("never include paid-licence artwork that cannot be published", () => {
    for (const file of svgs) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/Font Awesome Pro/i);
      expect(text, file).not.toMatch(/Commercial License/i);
    }
  });

  it("keep the attribution their free licence (CC BY 4.0) requires", () => {
    for (const file of svgs) {
      const text = readFileSync(file, "utf8");
      if (/Font Awesome/i.test(text)) {
        expect(text, file).toMatch(/Font Awesome Free .* by @fontawesome/);
        expect(text, file).toMatch(/CC BY 4\.0/);
      }
    }
  });
});
