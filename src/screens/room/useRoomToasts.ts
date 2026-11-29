import { useEffect, useRef } from "react";

import { describeRoundEnd, errorText } from "../../app/text";
import { useToast } from "../../app/toast";
import { useI18n } from "../../i18n";
import type { SessionSnapshot } from "../../net";

/**
 * Turns session events into toasts. Names are cached because a player who just
 * left is no longer in the latest view but still deserves a readable message.
 */
export function useRoomToasts(snapshot: SessionSnapshot): void {
  const { setToast } = useToast();
  const { t } = useI18n();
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

    const nameFor = (id: string) => names.current.get(id) ?? t("toast.someone");
    const you = view?.you;

    for (const event of events) {
      switch (event.type) {
        case "playerJoined":
          if (event.playerId !== you) {
            setToast({
              message: t("toast.joined", { name: nameFor(event.playerId) }),
              type: "info",
            });
          }
          break;
        case "playerLeft":
          setToast({
            message: t("toast.left", { name: nameFor(event.playerId) }),
            type: "info",
          });
          break;
        case "playerKicked":
          setToast({
            message: t("toast.kicked", { name: nameFor(event.playerId) }),
            type: "info",
          });
          break;
        case "voteFailed":
          setToast({ message: t("toast.voteFailed"), type: "danger" });
          break;
        case "voteCancelled":
          setToast({ message: t("toast.voteCancelled"), type: "info" });
          break;
        case "roundEnded": {
          setToast({
            message: describeRoundEnd(event.summary, nameFor, t),
            type: "info",
            autoClose: 15000,
          });
          const gained = event.summary.deltas.find((d) => d.playerId === you);
          if (gained) {
            setToast({
              message: t("toast.points", { count: gained.delta }),
              type: "success",
            });
          }
          break;
        }
        default:
          break;
      }
    }
  }, [view, events, eventSeq, setToast, t]);

  useEffect(() => {
    if (!rejection || rejection.n === handledRejections.current) return;
    handledRejections.current = rejection.n;
    setToast({ message: errorText(t, rejection.error), type: "danger" });
  }, [rejection, setToast, t]);
}
