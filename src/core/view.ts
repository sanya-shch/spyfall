import { minPlayersFor } from "./rules";
import type {
  LocationRef,
  PlayerId,
  Player,
  RoomCode,
  RoomSettings,
  RoomState,
  RoundSummary,
  Timer,
  Vote,
} from "./types";

export type Role = "spy" | "civilian" | "spectator";

export interface RoundView {
  readonly participants: readonly PlayerId[];
  readonly locationList: readonly LocationRef[];
  readonly startedAt: number;
  readonly timer: Timer;
  readonly role: Role;
  /** `null` for spies and spectators: that is the whole point of the game. */
  readonly location: LocationRef | null;
}

/**
 * What one player may see. `projectFor` is the only thing that should ever be
 * sent to a peer; the full `RoomState` holds the spies and must stay on the host.
 */
export interface RoomView {
  readonly code: RoomCode;
  readonly rev: number;
  readonly you: PlayerId;
  readonly hostId: PlayerId;
  readonly settings: RoomSettings;
  readonly minPlayers: number;
  readonly players: readonly Player[];
  readonly phase: "lobby" | "playing" | "voting";
  readonly round: RoundView | null;
  readonly vote: Vote | null;
  /** Spies and location are revealed here once the round is over. */
  readonly lastRound: RoundSummary | null;
}

export function projectFor(state: RoomState, viewer: PlayerId): RoomView {
  const base = {
    code: state.code,
    rev: state.rev,
    you: viewer,
    hostId: state.hostId,
    settings: state.settings,
    minPlayers: minPlayersFor(state.settings),
    players: state.players,
    lastRound: state.lastRound,
  };

  if (state.stage.phase === "lobby") {
    return { ...base, phase: "lobby", round: null, vote: null };
  }

  const { round } = state.stage;
  const role: Role = !round.participants.includes(viewer)
    ? "spectator"
    : round.spyIds.includes(viewer)
      ? "spy"
      : "civilian";

  return {
    ...base,
    phase: state.stage.phase,
    round: {
      participants: round.participants,
      locationList: round.locationList,
      startedAt: round.startedAt,
      timer: round.timer,
      role,
      location: role === "civilian" ? round.location : null,
    },
    vote: state.stage.phase === "voting" ? state.stage.vote : null,
  };
}
