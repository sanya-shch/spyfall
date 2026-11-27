import { describe, expect, it } from "vitest";

import { IMAGES } from "../assets/images";
import locations from "./locations";

describe("locations data", () => {
  it("has unique ids", () => {
    const ids = locations.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has a non-empty title for every location", () => {
    for (const { id, title } of locations) {
      expect(title.trim(), `title of ${id}`).not.toBe("");
    }
  });

  it("has an image for every location and for the spy card", () => {
    const images = IMAGES as Record<string, string>;
    for (const { id } of locations) {
      expect(images[id], `image for ${id}`).toBeTruthy();
    }
    expect(images.spy).toBeTruthy();
  });
});
