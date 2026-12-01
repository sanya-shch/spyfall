import { describe, expect, it } from "vitest";

import { contrastRatio } from "./color";
import { GRADIENTS } from "./palette";

describe("button gradients", () => {
  it("keep white labels readable on every stop", () => {
    for (const [name, { from, to }] of Object.entries(GRADIENTS)) {
      expect(
        contrastRatio("#ffffff", from),
        `${name} from`
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio("#ffffff", to), `${name} to`).toBeGreaterThanOrEqual(
        4.5
      );
    }
  });
});
