// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { feedback } from "../../app/feedback";
import type { SessionSnapshot } from "../../net";
import { useRoomFeedback } from "./useRoomFeedback";

const snapshot = (
  eventSeq: number,
  events: SessionSnapshot["events"]
): SessionSnapshot => ({ eventSeq, events, view: null }) as SessionSnapshot;

afterEach(() => vi.restoreAllMocks());

describe("useRoomFeedback", () => {
  it("plays once per new batch of events and not for history", () => {
    const play = vi.spyOn(feedback, "play").mockImplementation(() => undefined);
    const { rerender } = renderHook((s) => useRoomFeedback(s), {
      initialProps: snapshot(3, [{ type: "roundStarted" }]),
    });
    expect(play).not.toHaveBeenCalled();

    rerender(snapshot(4, [{ type: "roundStarted" }]));
    expect(play).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledWith("roundStart");

    rerender(snapshot(4, [{ type: "roundStarted" }]));
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("plays a single cue when one update carries several events", () => {
    const play = vi.spyOn(feedback, "play").mockImplementation(() => undefined);
    const { rerender } = renderHook((s) => useRoomFeedback(s), {
      initialProps: snapshot(0, []),
    });
    rerender(
      snapshot(1, [
        { type: "voteCancelled" },
        { type: "voteStarted", vote: {} as never },
        { type: "roundStarted" },
      ])
    );
    expect(play).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledWith("voteStart");
  });
});
