/**
 * Game domain types. Everything here is plain, JSON-serialisable data so a
 * state snapshot can be sent over any transport without custom (de)serialising.
 * Collections keyed by player id are arrays of entries, never objects, so a
 * peer-chosen id can never collide with `__proto__` or `constructor`.
 */

/** Opaque, transport-authenticated player identity. */
export type PlayerId = string;
export type RoomCode = string;

export interface LocationRef {
  readonly id: string;
  readonly title: string;
}

export interface Player {
  readonly id: PlayerId;
  readonly name: string;
  readonly points: number;
}

export interface RoomSettings {
  readonly spyCount: 1 | 2;
  readonly roundMs: number;
}

export type Ballot = "spy" | "not_spy";

export interface BallotEntry {
  readonly voterId: PlayerId;
  readonly ballot: Ballot;
}

/** The round clock is stored as data, never as a ticking counter. */
export type Timer =
  | { readonly status: "running"; readonly deadlineAt: number }
  | { readonly status: "paused"; readonly remainingMs: number };

export interface Round {
  /** Players dealt into this round. Players who join later wait for the next. */
  readonly participants: readonly PlayerId[];
  readonly spyIds: readonly PlayerId[];
  readonly location: LocationRef;
  readonly locationList: readonly LocationRef[];
  readonly startedAt: number;
  readonly timer: Timer;
}

export interface Vote {
  readonly accusedId: PlayerId;
  readonly accuserId: PlayerId;
  readonly ballots: readonly BallotEntry[];
  /** Missing ballots after this time fail the vote, so nobody can stall a game. */
  readonly deadlineAt: number;
}

export type Stage =
  | { readonly phase: "lobby" }
  | { readonly phase: "playing"; readonly round: Round }
  | { readonly phase: "voting"; readonly round: Round; readonly vote: Vote };

export type RoundEnd =
  | { readonly kind: "timeUp" }
  | {
      readonly kind: "voteCaughtSpy";
      readonly accusedId: PlayerId;
      readonly accuserId: PlayerId;
      readonly ballots: readonly BallotEntry[];
    }
  | {
      readonly kind: "voteWrongPerson";
      readonly accusedId: PlayerId;
      readonly accuserId: PlayerId;
      readonly ballots: readonly BallotEntry[];
    }
  | {
      readonly kind: "spyGuessedRight";
      readonly spyId: PlayerId;
      readonly locationId: string;
    }
  | {
      readonly kind: "spyGuessedWrong";
      readonly spyId: PlayerId;
      readonly locationId: string;
    }
  | {
      readonly kind: "cancelled";
      readonly reason: "hostAborted" | "spyLeft" | "notEnoughPlayers";
    };

export interface ScoreDelta {
  readonly playerId: PlayerId;
  readonly delta: number;
}

export interface RoundSummary {
  readonly end: RoundEnd;
  readonly spyIds: readonly PlayerId[];
  readonly location: LocationRef;
  readonly deltas: readonly ScoreDelta[];
  readonly endedAt: number;
}

/** Full, authoritative state. It contains secrets: only the host may hold it. */
export interface RoomState {
  readonly code: RoomCode;
  /** Empty string once the last player has left. */
  readonly hostId: PlayerId;
  readonly settings: RoomSettings;
  readonly players: readonly Player[];
  readonly banned: readonly PlayerId[];
  readonly stage: Stage;
  readonly lastRound: RoundSummary | null;
  /** Incremented by exactly one on every accepted state change. */
  readonly rev: number;
}

/** Output of the dealer: who is a spy, where everyone is. */
export interface Deal {
  readonly spyIds: readonly PlayerId[];
  readonly location: LocationRef;
  readonly locationList: readonly LocationRef[];
}

interface ActionBase {
  /** Authenticated sender, set by the transport and never read from a payload. */
  readonly by: PlayerId;
  /** Host-stamped time in ms. The reducer never reads a clock itself. */
  readonly at: number;
}

export type Action =
  | (ActionBase & { readonly type: "join"; readonly name: string })
  | (ActionBase & { readonly type: "leave" })
  | (ActionBase & { readonly type: "kick"; readonly target: PlayerId })
  | (ActionBase & {
      readonly type: "updateSettings";
      readonly settings: Partial<RoomSettings>;
    })
  | (ActionBase & { readonly type: "startRound"; readonly deal: Deal })
  | (ActionBase & { readonly type: "accuse"; readonly accusedId: PlayerId })
  | (ActionBase & { readonly type: "castVote"; readonly ballot: Ballot })
  | (ActionBase & {
      readonly type: "guessLocation";
      readonly locationId: string;
    })
  | (ActionBase & { readonly type: "timeUp" })
  | (ActionBase & { readonly type: "closeVote" })
  | (ActionBase & { readonly type: "abortRound" });

export const GAME_ERRORS = [
  "invalidRoom",
  "invalidPlayerId",
  "invalidName",
  "nameTaken",
  "roomFull",
  "banned",
  "notAPlayer",
  "notParticipant",
  "notHost",
  "notSpy",
  "wrongPhase",
  "notEnoughPlayers",
  "invalidDeal",
  "invalidTarget",
  "invalidSettings",
  "accusedCannotVote",
  "alreadyVoted",
  "unknownLocation",
  "timeExpired",
  "timeNotExpired",
] as const;

export type GameError = (typeof GAME_ERRORS)[number];

/** Facts for the UI (toasts, sounds). They never drive game logic. */
export type GameEvent =
  | { readonly type: "playerJoined"; readonly playerId: PlayerId }
  | { readonly type: "playerLeft"; readonly playerId: PlayerId }
  | { readonly type: "playerKicked"; readonly playerId: PlayerId }
  | { readonly type: "hostChanged"; readonly hostId: PlayerId }
  | { readonly type: "roomEmpty" }
  | { readonly type: "roundStarted" }
  | { readonly type: "voteStarted"; readonly vote: Vote }
  | { readonly type: "voteFailed"; readonly vote: Vote }
  | { readonly type: "voteCancelled" }
  | { readonly type: "roundEnded"; readonly summary: RoundSummary };

export type ActionResult =
  | {
      readonly ok: true;
      readonly state: RoomState;
      readonly events: readonly GameEvent[];
    }
  | { readonly ok: false; readonly error: GameError };
