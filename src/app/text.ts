import type {
  GameError,
  LocationRef,
  PlayerId,
  RoomView,
  RoundSummary,
} from "../core";
import type { SessionStatus } from "../net";

export const gameErrorText: Record<GameError, string> = {
  invalidRoom: "That room is not valid.",
  invalidPlayerId: "Your identity could not be verified.",
  invalidName: "Pick a name of 1–15 characters.",
  nameTaken: "That name is already taken in this room.",
  roomFull: "The room is full.",
  banned: "You were removed from this room.",
  notAPlayer: "You are not in this room.",
  notParticipant: "You are not part of the current round.",
  notHost: "Only the host can do that.",
  notSpy: "Only the spy can do that.",
  wrongPhase: "That is not possible right now.",
  notEnoughPlayers: "Not enough players yet.",
  invalidDeal: "The round could not be dealt. Try again.",
  invalidTarget: "That player cannot be chosen.",
  invalidSettings: "Those settings are not allowed.",
  accusedCannotVote: "You cannot vote on yourself.",
  alreadyVoted: "You have already voted.",
  unknownLocation: "That location is not on the list.",
  timeExpired: "Time is up.",
  timeNotExpired: "Too early.",
};

export const statusText: Partial<Record<SessionStatus, string>> = {
  kicked: "The host removed you from this room.",
  left: "You left the room.",
  closed: "The host closed the room.",
  rejected: "The host did not let you in.",
  error: "The connection to the room failed.",
};

export const nameOf = (view: Pick<RoomView, "players">, id: PlayerId): string =>
  view.players.find((p) => p.id === id)?.name ?? "someone";

/** One sentence per way a round can end, for the result card and toasts. */
export function describeRoundEnd(
  summary: RoundSummary,
  nameFor: (id: PlayerId) => string
): string {
  const { end } = summary;
  switch (end.kind) {
    case "timeUp":
      return "Time ran out. The spy gets away.";
    case "voteCaughtSpy":
      return `${nameFor(end.accusedId)} was the spy and got caught.`;
    case "voteWrongPerson":
      return `${nameFor(end.accusedId)} was innocent. The spy wins.`;
    case "spyGuessedRight":
      return `${nameFor(end.spyId)} guessed the location. The spy wins.`;
    case "spyGuessedWrong":
      return `${nameFor(end.spyId)} guessed wrong. The civilians win.`;
    case "cancelled":
      return end.reason === "hostAborted"
        ? "The host ended the round."
        : end.reason === "spyLeft"
          ? "The spy left, so the round was cancelled."
          : "Too few players were left, so the round was cancelled.";
  }
}

export const locationTitle = (
  list: readonly LocationRef[],
  id: string
): string => list.find((l) => l.id === id)?.title ?? id;
