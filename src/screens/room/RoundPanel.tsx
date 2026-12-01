import { GRADIENTS } from "../../app/palette";
import { useState } from "react";

import { nameOf } from "../../app/text";
import GradientButton from "../../components/GradientButton";
import { ConfirmDialog } from "../../components/Modal";
import type { PlayerId, RoomView } from "../../core";
import { useI18n } from "../../i18n";
import type { Intent } from "../../net";
import { GameCard } from "./GameCard";
import { GuessDialog } from "./GuessDialog";
import { LocationGrid } from "./LocationGrid";
import { PlayerList } from "./PlayerList";
import { RoundTimer } from "./RoundTimer";

interface Props {
  view: RoomView;
  online: ReadonlySet<PlayerId>;
  hostNow: () => number;
  send: (intent: Intent) => void;
}

const toggled = <T,>(set: ReadonlySet<T>, item: T): Set<T> => {
  const next = new Set(set);
  if (!next.delete(item)) next.add(item);
  return next;
};

/**
 * The running round. Crossed-off players and places are plain local state here;
 * the parent keys this component by round, so they reset when a new round
 * starts and survive every state update in between.
 */
export function RoundPanel({ view, online, hostNow, send }: Props) {
  const { t } = useI18n();
  const { round } = view;
  const isHost = view.you === view.hostId;
  const [struckPlayers, setStruckPlayers] = useState<ReadonlySet<PlayerId>>(
    new Set()
  );
  const [struckPlaces, setStruckPlaces] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [accuse, setAccuse] = useState<PlayerId | null>(null);
  const [guessOpen, setGuessOpen] = useState(false);
  const [abortOpen, setAbortOpen] = useState(false);

  if (!round) return null;
  const isSpy = round.role === "spy";
  const isCivilian = round.role === "civilian";
  const inRound = round.role !== "spectator";

  return (
    <>
      {inRound && <RoundTimer timer={round.timer} hostNow={hostNow} />}

      <GameCard round={round} />

      {isSpy && (
        <GradientButton
          colorOne={GRADIENTS.blue.from}
          colorTwo={GRADIENTS.blue.to}
          onClick={() => setGuessOpen(true)}
        >
          {t("round.guess")}
        </GradientButton>
      )}

      <PlayerList
        players={view.players}
        online={online}
        you={view.you}
        hostId={view.hostId}
        participants={round.participants}
        struck={struckPlayers}
        {...(isCivilian
          ? {
              onToggleStrike: (id: PlayerId) =>
                setStruckPlayers((s) => toggled(s, id)),
            }
          : {})}
        {...(inRound && !isSpy ? { onAccuse: setAccuse } : {})}
      />

      {inRound && (
        <LocationGrid
          locations={round.locationList}
          canStrike={isSpy}
          struck={struckPlaces}
          onToggle={(id) => setStruckPlaces((s) => toggled(s, id))}
        />
      )}

      {isHost && (
        <GradientButton
          colorOne={GRADIENTS.violet.from}
          colorTwo={GRADIENTS.violet.to}
          onClick={() => setAbortOpen(true)}
        >
          {t("round.end")}
        </GradientButton>
      )}

      <ConfirmDialog
        open={accuse !== null}
        title={t("round.accuseTitle")}
        description={t("round.accuseDescription", {
          name: accuse ? nameOf(view, accuse, t("toast.someone")) : "",
        })}
        confirmLabel={t("round.accuseConfirm")}
        onConfirm={() => {
          if (accuse) send({ type: "accuse", accusedId: accuse });
          setAccuse(null);
        }}
        onCancel={() => setAccuse(null)}
      />
      <ConfirmDialog
        open={abortOpen}
        title={t("round.endTitle")}
        description={t("round.endDescription")}
        confirmLabel={t("round.endConfirm")}
        onConfirm={() => {
          send({ type: "abortRound" });
          setAbortOpen(false);
        }}
        onCancel={() => setAbortOpen(false)}
      />
      <GuessDialog
        open={guessOpen}
        locations={round.locationList}
        onGuess={(locationId) => send({ type: "guessLocation", locationId })}
        onClose={() => setGuessOpen(false)}
      />
    </>
  );
}
