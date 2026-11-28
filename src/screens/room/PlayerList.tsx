import type { Player, PlayerId } from "../../core";
import GradientButton from "../../components/GradientButton";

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
  return (
    <section className="panel names-list" aria-label="Players">
      <h2 className="panel-title">Players</h2>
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
                aria-label={isOnline ? "online" : "offline"}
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
                  {isYou && <span className="muted"> (you)</span>}
                </span>
              )}
              {player.id === hostId && <span className="badge">host</span>}
              {waiting && <span className="badge muted">next round</span>}
              <span className="points" aria-label={`${player.points} points`}>
                {player.points}
              </span>
              {onKick && !isYou && player.id !== hostId && (
                <GradientButton
                  colorOne="#f06966"
                  colorTwo="#ca3e47"
                  onClick={() => onKick(player.id)}
                >
                  Kick
                </GradientButton>
              )}
              {onAccuse && !isYou && !waiting && (
                <GradientButton
                  colorOne="#755bea"
                  colorTwo="#ff72c0"
                  onClick={() => onAccuse(player.id)}
                >
                  Put to vote
                </GradientButton>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
