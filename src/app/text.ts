import type { GameError, PlayerId, RoomView, RoundSummary } from "../core";
import type { Translate } from "../i18n";
import type { SessionStatus } from "../net";

export const errorText = (t: Translate, code: GameError): string =>
  t(`error.${code}`);

/** Message for a session that is no longer (or not yet) inside the room. */
export function statusText(t: Translate, status: SessionStatus): string {
  switch (status) {
    case "kicked":
    case "left":
    case "closed":
    case "rejected":
    case "error":
      return t(`status.${status}`);
    default:
      return t("status.unknown");
  }
}

export const nameOf = (
  view: Pick<RoomView, "players">,
  id: PlayerId,
  fallback = "?"
): string => view.players.find((p) => p.id === id)?.name ?? fallback;

/** One sentence per way a round can end, for the result card and toasts. */
export function describeRoundEnd(
  summary: RoundSummary,
  nameFor: (id: PlayerId) => string,
  t: Translate
): string {
  const { end } = summary;
  switch (end.kind) {
    case "timeUp":
      return t("result.timeUp");
    case "voteCaughtSpy":
      return t("result.voteCaughtSpy", { name: nameFor(end.accusedId) });
    case "voteWrongPerson":
      return t("result.voteWrongPerson", { name: nameFor(end.accusedId) });
    case "spyGuessedRight":
      return t("result.spyGuessedRight", { name: nameFor(end.spyId) });
    case "spyGuessedWrong":
      return t("result.spyGuessedWrong", { name: nameFor(end.spyId) });
    case "cancelled":
      return t(`result.${end.reason}`);
  }
}
