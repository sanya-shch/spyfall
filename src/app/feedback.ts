import { useSyncExternalStore } from "react";

import type { GameEvent, PlayerId } from "../core";
import { loadFeedbackEnabled, saveFeedbackEnabled } from "./storage";

export type CueName =
  | "join"
  | "leave"
  | "roundStart"
  | "voteStart"
  | "voteFailed"
  | "roundEnd"
  | "win";

interface Note {
  readonly freq: number;
  // Seconds after the cue starts.
  readonly at: number;
  readonly duration: number;
  readonly wave: OscillatorType;
}

interface Cue {
  readonly notes: readonly Note[];
  // Vibration pattern in ms (vibrate, pause, vibrate...). Absent: silent buzz-wise.
  readonly vibrate?: readonly number[];
}

const note = (
  freq: number,
  at: number,
  duration: number,
  wave: OscillatorType = "triangle"
): Note => ({ freq, at, duration, wave });

// Everything is synthesised, so there are no audio files to download or license.
export const CUES: Readonly<Record<CueName, Cue>> = {
  join: { notes: [note(660, 0, 0.08, "sine"), note(880, 0.08, 0.12, "sine")] },
  leave: { notes: [note(660, 0, 0.08, "sine"), note(440, 0.08, 0.14, "sine")] },
  roundStart: {
    notes: [
      note(523, 0, 0.12),
      note(659, 0.1, 0.12),
      note(784, 0.2, 0.12),
      note(1047, 0.3, 0.3),
    ],
    vibrate: [60],
  },
  voteStart: {
    notes: [note(880, 0, 0.12), note(660, 0.14, 0.12), note(880, 0.28, 0.16)],
    vibrate: [80, 60, 80],
  },
  voteFailed: {
    notes: [note(330, 0, 0.14, "sawtooth"), note(220, 0.14, 0.22, "sawtooth")],
    vibrate: [150],
  },
  roundEnd: {
    notes: [note(784, 0, 0.15), note(659, 0.15, 0.15), note(523, 0.3, 0.35)],
    vibrate: [120],
  },
  win: {
    notes: [
      note(523, 0, 0.1),
      note(659, 0.1, 0.1),
      note(784, 0.2, 0.1),
      note(1047, 0.3, 0.4),
    ],
    vibrate: [60, 40, 120],
  },
};

// The cue must never depend on a player's secret role: a different sound or
// buzz for the spy would give them away to everyone sitting nearby.
export function cueFor(
  event: GameEvent,
  you: PlayerId | undefined
): CueName | null {
  switch (event.type) {
    case "playerJoined":
      return event.playerId === you ? null : "join";
    case "playerLeft":
    case "playerKicked":
      return "leave";
    case "roundStarted":
      return "roundStart";
    case "voteStarted":
      return "voteStart";
    case "voteFailed":
      return "voteFailed";
    case "roundEnded":
      return event.summary.deltas.some((d) => d.playerId === you && d.delta > 0)
        ? "win"
        : "roundEnd";
    default:
      return null;
  }
}

export interface FeedbackDeps {
  readonly createAudio: () => AudioContext | null;
  readonly vibrate: ((pattern: number[]) => boolean) | null;
  readonly reducedMotion: () => boolean;
  readonly load: () => boolean;
  readonly save: (enabled: boolean) => void;
}

const MASTER_GAIN = 0.12;

export function createFeedback(deps: FeedbackDeps) {
  let enabled = deps.load();
  let audio: AudioContext | null = null;
  const listeners = new Set<() => void>();

  const context = () => {
    audio ??= deps.createAudio();
    return audio;
  };

  // Browsers only allow audio after a user gesture: call this from one.
  function unlock(): void {
    const ctx = context();
    if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
  }

  function playTones(ctx: AudioContext, notes: readonly Note[]): void {
    const start = ctx.currentTime;
    for (const { freq, at, duration, wave } of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const from = start + at;
      const to = from + duration;
      osc.type = wave;
      osc.frequency.value = freq;
      // A short fade in and out avoids clicks at the note edges.
      gain.gain.setValueAtTime(0.0001, from);
      gain.gain.linearRampToValueAtTime(MASTER_GAIN, from + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, to);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(from);
      osc.stop(to + 0.02);
    }
  }

  function play(name: CueName): void {
    if (!enabled) return;
    const cue = CUES[name];
    try {
      const ctx = context();
      if (ctx) {
        if (ctx.state === "suspended") void ctx.resume().catch(() => {});
        playTones(ctx, cue.notes);
      }
      if (cue.vibrate && deps.vibrate && !deps.reducedMotion()) {
        deps.vibrate([...cue.vibrate]);
      }
    } catch {
      // Feedback is a nicety: a blocked or broken audio stack must not hurt the game.
    }
  }

  return {
    play,
    unlock,
    isEnabled: () => enabled,
    setEnabled(next: boolean): void {
      if (next === enabled) return;
      enabled = next;
      deps.save(next);
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type Feedback = ReturnType<typeof createFeedback>;

const browserDeps: FeedbackDeps = {
  createAudio: () =>
    typeof AudioContext === "undefined" ? null : new AudioContext(),
  vibrate:
    typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
      ? (pattern) => navigator.vibrate(pattern)
      : null,
  reducedMotion: () =>
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  load: loadFeedbackEnabled,
  save: saveFeedbackEnabled,
};

export const feedback = createFeedback(browserDeps);

export function useFeedbackEnabled(): boolean {
  return useSyncExternalStore(
    feedback.subscribe,
    feedback.isEnabled,
    () => false
  );
}
