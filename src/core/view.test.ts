import { describe, expect, it } from "vitest";

import { applyAction } from "./reducer";
import { T0, expectOk, lobbyOf, pid, playingOf, run } from "./testing";
import { projectFor } from "./view";

describe("projectFor", () => {
  const state = run(playingOf(4, [pid(1)]), {
    type: "join",
    by: pid(7),
    at: T0,
    name: "Waiting",
  });

  it("shows the location to civilians only", () => {
    const view = projectFor(state, pid(0));
    expect(view.round?.role).toBe("civilian");
    expect(view.round?.location?.id).toBe("loc-0");
  });

  it("hides the location from the spy and says so", () => {
    const view = projectFor(state, pid(1));
    expect(view.round?.role).toBe("spy");
    expect(view.round?.location).toBeNull();
  });

  it("treats late joiners as spectators with no secrets", () => {
    const view = projectFor(state, pid(7));
    expect(view.round?.role).toBe("spectator");
    expect(view.round?.location).toBeNull();
  });

  it("never leaks the spies or the location to any non-civilian view", () => {
    for (const viewer of [pid(1), pid(7)]) {
      const json = JSON.stringify(projectFor(state, viewer));
      expect(json).not.toContain("spyIds");
      expect(json).not.toContain('"location":{');
    }
    expect(JSON.stringify(projectFor(state, pid(0)))).not.toContain("spyIds");
  });

  it("reveals spies and location once the round has ended", () => {
    const ended = expectOk(
      applyAction(state, { type: "abortRound", by: pid(0), at: T0 + 1 })
    ).state;
    const view = projectFor(ended, pid(2));
    expect(view.phase).toBe("lobby");
    expect(view.round).toBeNull();
    expect(view.lastRound?.spyIds).toEqual([pid(1)]);
    expect(view.lastRound?.location.id).toBe("loc-0");
  });

  it("exposes the vote while it is open", () => {
    const voting = run(playingOf(4), {
      type: "accuse",
      by: pid(0),
      at: T0 + 1,
      accusedId: pid(2),
    });
    const view = projectFor(voting, pid(3));
    expect(view.phase).toBe("voting");
    expect(view.vote?.accusedId).toBe(pid(2));
  });

  it("reports the player minimum for the current settings", () => {
    expect(projectFor(lobbyOf(3), pid(0)).minPlayers).toBe(3);
    expect(projectFor(lobbyOf(3, { spyCount: 2 }), pid(0)).minPlayers).toBe(5);
  });
});
