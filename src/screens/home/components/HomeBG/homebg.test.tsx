// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import HomeBG, { planeFor } from ".";

afterEach(cleanup);

const PITCH = 104;
const ROW = 74;
const ANGLE = Math.PI / 6;

/** Can every point of a w×h screen be reached by the tilted plane? */
function covers(w: number, h: number) {
  const { cols, rows } = planeFor(w, h);
  const [pw, ph] = [cols * PITCH, rows * ROW];
  // Screen corners relative to the plane's centre, undone from the -30° tilt.
  const corners = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [-w / 2, h / 2],
    [w / 2, h / 2],
  ] as const;
  return corners.every(([x, y]) => {
    const u = x * Math.cos(ANGLE) - y * Math.sin(ANGLE);
    const v = x * Math.sin(ANGLE) + y * Math.cos(ANGLE);
    // `rotate(-30deg)` turns the plane counter-clockwise; undoing it is +30°.
    return Math.abs(u) <= pw / 2 && Math.abs(v) <= ph / 2;
  });
}

describe("planeFor", () => {
  it("covers every screen from a phone to 4K, in both orientations", () => {
    const sizes = [
      [320, 568],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1280, 720],
      [1440, 900],
      [1920, 1080],
      [2560, 1440],
      [3440, 1440],
      [3840, 2160],
      [1024, 3000],
    ] as const;
    for (const [w, h] of sizes) expect(covers(w, h), `${w}x${h}`).toBe(true);
  });

  it("keeps a margin of at least one icon beyond the exact fit", () => {
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ] as const) {
      const { cols, rows } = planeFor(w, h);
      const exactW = w * Math.cos(ANGLE) + h * Math.sin(ANGLE);
      const exactH = w * Math.sin(ANGLE) + h * Math.cos(ANGLE);
      expect(cols * PITCH).toBeGreaterThanOrEqual(exactW + 2 * PITCH);
      expect(rows * ROW).toBeGreaterThanOrEqual(exactH + 2 * ROW);
    }
  });

  it("grows with the screen but stays modest on small ones", () => {
    const small = planeFor(390, 844);
    const large = planeFor(2560, 1440);
    expect(large.cols).toBeGreaterThan(small.cols);
    expect(large.rows).toBeGreaterThan(small.rows);
    expect(small.cols * small.rows * 2).toBeLessThan(600);
  });
});

describe("HomeBG", () => {
  it("renders belts of two identical copies, hidden from assistive tech", () => {
    const { container } = render(<HomeBG />);
    const plane = container.querySelector(".bg-plane");
    expect(plane?.getAttribute("aria-hidden")).toBe("true");

    const tracks = [...container.querySelectorAll(".bg-track")];
    expect(tracks.length).toBeGreaterThan(5);
    for (const track of tracks) {
      const kinds = [...track.querySelectorAll("svg")].map((s) =>
        s.getAttribute("data-kind")
      );
      const half = kinds.length / 2;
      expect(Number.isInteger(half)).toBe(true);
      expect(kinds.slice(0, half)).toEqual(kinds.slice(half));
    }
  });

  it("alternates the drift direction row by row at the original speed", () => {
    const { container } = render(<HomeBG />);
    const tracks = [...container.querySelectorAll<HTMLElement>(".bg-track")];
    tracks.forEach((track, i) => {
      expect(track.classList.contains("reverse")).toBe(i % 2 === 1);
    });
    const { cols } = planeFor(window.innerWidth, window.innerHeight);
    const seconds = parseFloat(tracks[0]?.style.animationDuration ?? "0");
    // One copy per cycle at 52 px/s.
    expect(seconds).toBeCloseTo((cols * PITCH) / 52, 5);
  });

  it("keeps what is already drawn when the window is resized", async () => {
    const { container } = render(<HomeBG />);
    const firstRow = () =>
      [...(container.querySelector(".bg-track")?.querySelectorAll("svg") ?? [])]
        .slice(0, 8)
        .map((s) => s.getAttribute("data-kind"));
    const before = firstRow();

    await act(async () => {
      Object.assign(window, { innerWidth: 2560, innerHeight: 1440 });
      window.dispatchEvent(new Event("resize"));
      await new Promise((r) => setTimeout(r, 250));
    });
    expect(firstRow()).toEqual(before);
    expect(container.querySelectorAll("svg").length).toBeGreaterThan(300);
  });
});
