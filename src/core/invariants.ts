import { LIMITS } from "./rules";
import type { RoomState } from "./types";

/**
 * Structural rules every reachable `RoomState` satisfies. The reducer never
 * produces a state that breaks them, and state restored from storage must
 * pass them before the host trusts it. Returns the first violation, or `null`.
 */
export function checkRoomInvariants(state: RoomState): string | null {
  const ids = state.players.map((p) => p.id);
  if (new Set(ids).size !== ids.length) return "duplicate player ids";
  if (ids.length > LIMITS.maxPlayers) return "too many players";
  if (ids.length > 0 && !ids.includes(state.hostId))
    return "host is not a player";
  if (state.banned.some((id) => ids.includes(id)))
    return "a banned id is seated";
  if (state.players.some((p) => p.points < 0)) return "negative points";

  const { stage } = state;
  if (stage.phase === "lobby") return null;
  if (state.lastRound !== null) return "lastRound set during a round";

  const { round } = stage;
  const present = new Set(ids);
  if (round.participants.length < LIMITS.minPlayersToContinue) {
    return "too few participants";
  }
  if (round.participants.some((id) => !present.has(id))) {
    return "participant is not a player";
  }
  if (!round.spyIds.some((id) => round.participants.includes(id))) {
    return "no spy among participants";
  }
  if (!round.locationList.some((l) => l.id === round.location.id)) {
    return "location not in the list";
  }
  const expected = stage.phase === "playing" ? "running" : "paused";
  if (round.timer.status !== expected) return "timer does not match the phase";

  if (stage.phase === "voting") {
    const { vote } = stage;
    if (!round.participants.includes(vote.accusedId))
      return "accused is not playing";
    if (!round.participants.includes(vote.accuserId))
      return "accuser is not playing";
    const voters = round.participants.filter((id) => id !== vote.accusedId);
    const cast = vote.ballots.map((b) => b.voterId);
    if (new Set(cast).size !== cast.length) return "duplicate ballots";
    if (cast.some((id) => !voters.includes(id)))
      return "ballot from a non-voter";
    if (cast.length >= voters.length)
      return "a complete ballot box was left open";
  }
  return null;
}

// Shifts running deadlines forward by the time the host was away, so a reload
// does not eat into the players' round or vote.
export function rebaseTime(
  state: RoomState,
  savedAt: number,
  now: number
): RoomState {
  const away = Math.max(0, now - savedAt);
  if (away === 0 || state.stage.phase === "lobby") return state;

  const { stage } = state;
  const round = {
    ...stage.round,
    timer:
      stage.round.timer.status === "running"
        ? {
            ...stage.round.timer,
            deadlineAt: stage.round.timer.deadlineAt + away,
          }
        : stage.round.timer,
  };
  return {
    ...state,
    rev: state.rev + 1,
    stage:
      stage.phase === "playing"
        ? { phase: "playing", round }
        : {
            phase: "voting",
            round,
            vote: { ...stage.vote, deadlineAt: stage.vote.deadlineAt + away },
          },
  };
}
