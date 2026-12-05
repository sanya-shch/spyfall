import { describe, expect, it, vi } from "vitest";

import type { GameEvent, RoundSummary } from "../core";
import { CUES, type FeedbackDeps, createFeedback, cueFor } from "./feedback";

function fakeAudio(state: AudioContextState = "running") {
  const oscillators: { frequency: { value: number }; start: () => void }[] = [];
  const ctx = {
    state,
    currentTime: 0,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: () => {
      const osc = {
        type: "sine",
        frequency: { value: 0 },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    },
    createGain: () => ({
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }),
  };
  return { ctx, oscillators };
}

function setup(overrides: Partial<FeedbackDeps> = {}, enabled = true) {
  const audio = fakeAudio();
  const vibrate = vi.fn(() => true);
  const save = vi.fn();
  const feedback = createFeedback({
    createAudio: () => audio.ctx as unknown as AudioContext,
    vibrate,
    reducedMotion: () => false,
    load: () => enabled,
    save,
    ...overrides,
  });
  return { feedback, audio, vibrate, save };
}

describe("feedback", () => {
  it("plays every note of a cue and vibrates", () => {
    const { feedback, audio, vibrate } = setup();
    feedback.play("roundStart");
    expect(audio.oscillators.map((o) => o.frequency.value)).toEqual(
      CUES.roundStart.notes.map((n) => n.freq)
    );
    expect(vibrate).toHaveBeenCalledWith([60]);
  });

  it("is silent while turned off, and remembers the choice", () => {
    const { feedback, audio, vibrate, save } = setup({}, false);
    feedback.play("voteStart");
    expect(audio.oscillators).toHaveLength(0);
    expect(vibrate).not.toHaveBeenCalled();

    const seen = vi.fn();
    feedback.subscribe(seen);
    feedback.setEnabled(true);
    expect(save).toHaveBeenCalledWith(true);
    expect(seen).toHaveBeenCalledTimes(1);
    feedback.play("voteStart");
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });

  it("skips vibration for reduced motion and on devices without it", () => {
    const reduced = setup({ reducedMotion: () => true });
    reduced.feedback.play("win");
    expect(reduced.vibrate).not.toHaveBeenCalled();
    expect(reduced.audio.oscillators.length).toBeGreaterThan(0);

    const noVibration = setup({ vibrate: null });
    noVibration.feedback.play("win");
    expect(noVibration.audio.oscillators.length).toBeGreaterThan(0);
  });

  it("never throws when audio is missing or broken", () => {
    const none = setup({ createAudio: () => null });
    expect(() => none.feedback.play("join")).not.toThrow();

    const broken = setup({
      createAudio: () => {
        throw new Error("blocked");
      },
    });
    expect(() => broken.feedback.play("join")).not.toThrow();
  });

  it("resumes a suspended context on unlock", () => {
    const audio = fakeAudio("suspended");
    const feedback = createFeedback({
      createAudio: () => audio.ctx as unknown as AudioContext,
      vibrate: null,
      reducedMotion: () => false,
      load: () => true,
      save: () => undefined,
    });
    feedback.unlock();
    expect(audio.ctx.resume).toHaveBeenCalled();
  });
});

describe("cueFor", () => {
  const summary = (deltas: RoundSummary["deltas"]) =>
    ({ deltas }) as unknown as RoundSummary;
  const ended = (deltas: RoundSummary["deltas"]): GameEvent => ({
    type: "roundEnded",
    summary: summary(deltas),
  });

  it("ignores your own join and plays for others", () => {
    expect(cueFor({ type: "playerJoined", playerId: "me" }, "me")).toBeNull();
    expect(cueFor({ type: "playerJoined", playerId: "x" }, "me")).toBe("join");
  });

  it("gives the same start cue to everyone, spy or not", () => {
    expect(cueFor({ type: "roundStarted" }, "spy")).toBe("roundStart");
    expect(cueFor({ type: "roundStarted" }, "civilian")).toBe("roundStart");
  });

  it("celebrates only when you scored", () => {
    expect(cueFor(ended([{ playerId: "me", delta: 2 }]), "me")).toBe("win");
    expect(cueFor(ended([{ playerId: "x", delta: 2 }]), "me")).toBe("roundEnd");
    expect(cueFor(ended([]), "me")).toBe("roundEnd");
  });

  it("stays quiet for events that already have no sound", () => {
    expect(cueFor({ type: "voteCancelled" }, "me")).toBeNull();
    expect(cueFor({ type: "roomEmpty" }, "me")).toBeNull();
  });
});
