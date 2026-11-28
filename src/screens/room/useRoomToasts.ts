import { useEffect, useRef } from "react";

import { useToast } from "../../app/toast";
import { describeRoundEnd, gameErrorText } from "../../app/text";
import type { SessionSnapshot } from "../../net";

/**
 * Turns session events into toasts. Names are cached because a player who just
 * left is no longer in the latest view but still deserves a readable message.
 */
export function useRoomToasts(snapshot: SessionSnapshot): void {
  const { setToast } = useToast();
  const names = useRef(new Map<string, string>());
  const handledEvents = useRef(0);
  const handledRejections = useRef(0);
  const { view, events, eventSeq, rejection } = snapshot;

  useEffect(() => {
    for (const player of view?.players ?? []) {
      names.current.set(player.id, player.name);
    }
    if (eventSeq === handledEvents.current) return;
    handledEvents.current = eventSeq;

    const nameFor = (id: string) => names.current.get(id) ?? "someone";
    const you = view?.you;

    for (const event of events) {
      switch (event.type) {
        case "playerJoined":
          if (event.playerId !== you) {
            setToast({
              message: `${nameFor(event.playerId)} joined.`,
              type: "info",
            });
          }
          break;
        case "playerLeft":
          setToast({
            message: `${nameFor(event.playerId)} left.`,
            type: "info",
          });
          break;
        case "playerKicked":
          setToast({
            message: `${nameFor(event.playerId)} was removed.`,
            type: "info",
          });
          break;
        case "voteFailed":
          setToast({
            message: "The vote failed. The round goes on.",
            type: "danger",
          });
          break;
        case "voteCancelled":
          setToast({ message: "The vote was cancelled.", type: "info" });
          break;
        case "roundEnded": {
          setToast({
            message: describeRoundEnd(event.summary, nameFor),
            type: "info",
            autoClose: 15000,
          });
          const gained = event.summary.deltas.find((d) => d.playerId === you);
          if (gained) {
            setToast({
              message: `You earned ${gained.delta} ${gained.delta === 1 ? "point" : "points"}.`,
              type: "success",
            });
          }
          break;
        }
        default:
          break;
      }
    }
  }, [view, events, eventSeq, setToast]);

  useEffect(() => {
    if (!rejection || rejection.n === handledRejections.current) return;
    handledRejections.current = rejection.n;
    setToast({ message: gameErrorText[rejection.error], type: "danger" });
  }, [rejection, setToast]);
}
