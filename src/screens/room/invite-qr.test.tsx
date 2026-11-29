// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import jsQR from "jsqr";
import { afterEach, describe, expect, it } from "vitest";

import { InviteQr } from "./InviteQr";

afterEach(cleanup);

/** Rasterises the rendered SVG path the way a camera would see it. */
function rasterise(svg: Element, scale = 6) {
  const [, , size] = (svg.getAttribute("viewBox") ?? "").split(" ").map(Number);
  const dark = new Set<string>();
  const d = svg.querySelector("path")?.getAttribute("d") ?? "";
  for (const m of d.matchAll(/M(\d+) (\d+)h1v1h-1z/g))
    dark.add(`${m[1]},${m[2]}`);

  const width = (size as number) * scale;
  const data = new Uint8ClampedArray(width * width * 4);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const isDark = dark.has(
        `${Math.floor(x / scale)},${Math.floor(y / scale)}`
      );
      const i = (y * width + x) * 4;
      data.set(isDark ? [17, 17, 17, 255] : [255, 255, 255, 255], i);
    }
  }
  return { data, width };
}

describe("InviteQr", () => {
  const url =
    "https://sanya-shch.github.io/spyfall/#/join/ABCDEF~9fX2kLm8pQr7vBn3wZy4xT";

  it("renders an accessible image", () => {
    render(<InviteQr url={url} />);
    expect(screen.getByRole("img", { name: /qr code/i })).toBeTruthy();
  });

  it("encodes the invite so that an independent decoder reads it back", () => {
    render(<InviteQr url={url} />);
    const { data, width } = rasterise(screen.getByRole("img"));
    const decoded = jsQR(data, width, width);
    expect(decoded?.data).toBe(url);
  });

  it("keeps the four-module quiet zone scanners need, with the code centred", () => {
    render(<InviteQr url={url} />);
    const svg = screen.getByRole("img");
    const size = Number((svg.getAttribute("viewBox") ?? "").split(" ")[2]);
    const d = svg.querySelector("path")?.getAttribute("d") ?? "";
    const coords = [...d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map((m) => [
      Number(m[1]),
      Number(m[2]),
    ]) as [number, number][];

    // Finder patterns touch the symbol's edges, so the margins are exact.
    expect(Math.min(...coords.map(([x]) => x))).toBe(4);
    expect(Math.min(...coords.map(([, y]) => y))).toBe(4);
    expect(Math.max(...coords.map(([x]) => x))).toBe(size - 5);
    expect(Math.max(...coords.map(([, y]) => y))).toBe(size - 5);
  });

  it("encodes different links differently", () => {
    const { container, rerender } = render(<InviteQr url={url} />);
    const first = container.querySelector("path")?.getAttribute("d");
    rerender(<InviteQr url={`${url}x`} />);
    expect(container.querySelector("path")?.getAttribute("d")).not.toBe(first);
  });
});
