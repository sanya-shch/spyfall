import type { RoomSettings } from "./types";

/** Hard limits that keep a peer-to-peer room small and its inputs bounded. */
export const LIMITS = {
  nameMaxLength: 15,
  maxPlayers: 12,
  minRoundMs: 60_000,
  maxRoundMs: 30 * 60_000,
  /** A running round is cancelled when fewer participants remain. */
  minPlayersToContinue: 3,
  /** An open vote that is not completed in time fails (clock resumes). */
  voteMs: 60_000,
  /** How many locations are shown on the spy sheet each round. */
  locationListSize: 30,
  maxLocationListSize: 100,
} as const;

export const DEFAULT_SETTINGS: RoomSettings = {
  spyCount: 1,
  roundMs: 10 * 60_000,
};

/** Points awarded by the original game, kept 1:1. */
export const SCORING = {
  /** Round ran out of time: every spy gets this. */
  spyTimeUp: 2,
  /** Unanimous vote caught a spy. */
  caughtSpy: { accuser: 2, otherCivilian: 1 },
  /** Unanimous vote accused a civilian: every spy gets this. */
  wrongAccusation: { spy: 4 },
  /** Spy named the location correctly. */
  guessRight: { spy: 4 },
  /** Spy named the wrong location: every civilian gets this. */
  guessWrong: { civilian: 1 },
} as const;

export const minPlayersFor = (settings: RoomSettings): number =>
  settings.spyCount === 2 ? 5 : 3;
