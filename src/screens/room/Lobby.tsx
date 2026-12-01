import { GRADIENTS } from "../../app/palette";
import { useState } from "react";

import GradientButton from "../../components/GradientButton";
import { ConfirmDialog } from "../../components/Modal";
import { LIMITS, type PlayerId, type RoomView } from "../../core";
import { useI18n } from "../../i18n";
import type { Intent } from "../../net";
import { InvitePanel } from "./InvitePanel";
import { PlayerList } from "./PlayerList";
import { ResultCard } from "./ResultCard";

interface Props {
  view: RoomView;
  online: ReadonlySet<PlayerId>;
  inviteUrl: string;
  send: (intent: Intent) => void;
}

const ROUND_MINUTES = [5, 8, 10, 15] as const;

export function Lobby({ view, online, inviteUrl, send }: Props) {
  const { t } = useI18n();
  const isHost = view.you === view.hostId;
  const [kickTarget, setKickTarget] = useState<PlayerId | null>(null);
  const missing = Math.max(0, view.minPlayers - view.players.length);
  const roundMinutes = view.settings.roundMs / 60_000;
  const kickName = view.players.find((p) => p.id === kickTarget)?.name ?? "";

  return (
    <>
      <ResultCard view={view} />

      <InvitePanel url={inviteUrl} />

      <PlayerList
        players={view.players}
        online={online}
        you={view.you}
        hostId={view.hostId}
        {...(isHost ? { onKick: setKickTarget } : {})}
      />

      <section className="panel settings" aria-label={t("settings.title")}>
        <h2 className="panel-title">{t("settings.title")}</h2>
        {isHost ? (
          <>
            <fieldset>
              <legend>{t("settings.spies")}</legend>
              {([1, 2] as const).map((count) => (
                <label key={count} className="choice">
                  <input
                    type="radio"
                    name="spies"
                    checked={view.settings.spyCount === count}
                    onChange={() =>
                      send({
                        type: "updateSettings",
                        settings: { spyCount: count },
                      })
                    }
                  />
                  {count}
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>{t("settings.length")}</legend>
              {ROUND_MINUTES.map((minutes) => (
                <label key={minutes} className="choice">
                  <input
                    type="radio"
                    name="minutes"
                    checked={roundMinutes === minutes}
                    onChange={() =>
                      send({
                        type: "updateSettings",
                        settings: { roundMs: minutes * 60_000 },
                      })
                    }
                  />
                  {t("settings.minutesShort", { count: minutes })}
                </label>
              ))}
            </fieldset>
          </>
        ) : (
          <p>
            {t("settings.summary", {
              spies: t("settings.spyCount", { count: view.settings.spyCount }),
              minutes: t("settings.minutes", { count: roundMinutes }),
            })}
          </p>
        )}
        <p className="muted">
          {t("settings.limits", {
            min: view.minPlayers,
            max: LIMITS.maxPlayers,
          })}
        </p>
      </section>

      {isHost ? (
        <div className="actions">
          <GradientButton
            colorOne={GRADIENTS.blue.from}
            colorTwo={GRADIENTS.blue.to}
            disabled={missing > 0}
            onClick={() => send({ type: "startRound" })}
          >
            {t("lobby.start")}
          </GradientButton>
          {missing > 0 && (
            <p className="notice" role="status">
              {t("lobby.needMore", { count: missing })}
            </p>
          )}
        </div>
      ) : (
        <p className="notice" role="status">
          {t("lobby.waiting")}
        </p>
      )}

      <ConfirmDialog
        open={kickTarget !== null}
        title={t("lobby.kickTitle")}
        description={t("lobby.kickDescription", { name: kickName })}
        confirmLabel={t("lobby.kickConfirm")}
        onConfirm={() => {
          if (kickTarget) send({ type: "kick", target: kickTarget });
          setKickTarget(null);
        }}
        onCancel={() => setKickTarget(null)}
      />
    </>
  );
}
