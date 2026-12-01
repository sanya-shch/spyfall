import { GRADIENTS } from "../../app/palette";
import GradientButton from "../../components/GradientButton";
import type { Player, PlayerId } from "../../core";
import { useI18n } from "../../i18n";

interface Props {
  players: readonly Player[];
  online: ReadonlySet<PlayerId>;
  you: PlayerId;
  hostId: PlayerId;
  /** Only these take part in the running round; others are waiting. */
  participants?: readonly PlayerId[];
  /** Lobby: the host may remove players. */
  onKick?: (id: PlayerId) => void;
  /** Round: civilians cross off suspects locally. */
  struck?: ReadonlySet<PlayerId>;
  onToggleStrike?: (id: PlayerId) => void;
  onAccuse?: (id: PlayerId) => void;
}

export function PlayerList({
  players,
  online,
  you,
  hostId,
  participants,
  onKick,
  struck,
  onToggleStrike,
  onAccuse,
}: Props) {
  const { t } = useI18n();
  return (
    <section className="panel names-list" aria-label={t("players.title")}>
      <h2 className="panel-title">{t("players.title")}</h2>
      <ul>
        {players.map((player) => {
          const isYou = player.id === you;
          const waiting =
            participants !== undefined && !participants.includes(player.id);
          const isStruck = struck?.has(player.id) ?? false;
          const canStrike = !isYou && !waiting && onToggleStrike !== undefined;
          const isOnline = online.has(player.id);

          return (
            <li key={player.id} className={isYou ? "itsI" : undefined}>
              <span
                className={`dot ${isOnline ? "on" : "off"}`}
                role="img"
                aria-label={t(isOnline ? "players.online" : "players.offline")}
              />
              {canStrike ? (
                <button
                  type="button"
                  className={`name linklike ${isStruck ? "line-through" : ""}`}
                  aria-pressed={isStruck}
                  onClick={() => onToggleStrike(player.id)}
                >
                  {player.name}
                </button>
              ) : (
                <span className="name">
                  {player.name}
                  {isYou && <span className="muted"> {t("players.you")}</span>}
                </span>
              )}
              {player.id === hostId && (
                <span className="badge">{t("players.host")}</span>
              )}
              {waiting && (
                <span className="badge muted">{t("players.nextRound")}</span>
              )}
              <span
                className="points"
                aria-label={t("players.points", { count: player.points })}
              >
                {player.points}
              </span>
              {onKick && !isYou && player.id !== hostId && (
                <GradientButton
                  colorOne={GRADIENTS.red.from}
                  colorTwo={GRADIENTS.red.to}
                  onClick={() => onKick(player.id)}
                >
                  {t("players.kick")}
                </GradientButton>
              )}
              {onAccuse && !isYou && !waiting && (
                <GradientButton
                  colorOne={GRADIENTS.violet.from}
                  colorTwo={GRADIENTS.violet.to}
                  onClick={() => onAccuse(player.id)}
                >
                  {t("players.vote")}
                </GradientButton>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
