import { useState } from "react";

import { InvitePanel } from "./InvitePanel";
import { PlayerList } from "./PlayerList";
import { ResultCard } from "./ResultCard";
import GradientButton from "../../components/GradientButton";
import { ConfirmDialog } from "../../components/Modal";
import { LIMITS, type PlayerId, type RoomView } from "../../core";
import type { Intent } from "../../net";

interface Props {
  view: RoomView;
  online: ReadonlySet<PlayerId>;
  inviteUrl: string;
  send: (intent: Intent) => void;
}

const ROUND_MINUTES = [5, 8, 10, 15] as const;

export function Lobby({ view, online, inviteUrl, send }: Props) {
  const isHost = view.you === view.hostId;
  const [kickTarget, setKickTarget] = useState<PlayerId | null>(null);
  const missing = Math.max(0, view.minPlayers - view.players.length);
  const roundMinutes = view.settings.roundMs / 60_000;
  const kickName = view.players.find((p) => p.id === kickTarget)?.name;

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

      <section className="panel settings" aria-label="Game settings">
        <h2 className="panel-title">Settings</h2>
        {isHost ? (
          <>
            <fieldset>
              <legend>Spies</legend>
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
              <legend>Round length</legend>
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
                  {minutes} min
                </label>
              ))}
            </fieldset>
          </>
        ) : (
          <p>
            {view.settings.spyCount}{" "}
            {view.settings.spyCount === 1 ? "spy" : "spies"}, {roundMinutes}{" "}
            minutes per round
          </p>
        )}
        <p className="muted">
          Minimum {view.minPlayers} players · up to {LIMITS.maxPlayers}
        </p>
      </section>

      {isHost ? (
        <div className="actions">
          <GradientButton
            colorOne="#0162c8"
            colorTwo="#55e7fc"
            disabled={missing > 0}
            onClick={() => send({ type: "startRound" })}
          >
            Start game →
          </GradientButton>
          {missing > 0 && (
            <p className="notice" role="status">
              need {missing} more {missing === 1 ? "player" : "players"} to
              begin
            </p>
          )}
        </div>
      ) : (
        <p className="notice" role="status">
          Waiting for the host to start the game…
        </p>
      )}

      <ConfirmDialog
        open={kickTarget !== null}
        title="Kick player"
        description={`Kick ${kickName ?? "this player"}? They will be banned from this room and cannot join again.`}
        confirmLabel="Kick player"
        onConfirm={() => {
          if (kickTarget) send({ type: "kick", target: kickTarget });
          setKickTarget(null);
        }}
        onCancel={() => setKickTarget(null)}
      />
    </>
  );
}
