import { IMAGES } from "../../assets/images";
import type { RoundView } from "../../core";

const images = IMAGES as Record<string, string>;

export function GameCard({ round }: { round: RoundView }) {
  if (round.role === "spectator") {
    return (
      <p className="notice" role="status">
        A round is running. You will play in the next one. ⏱️
      </p>
    );
  }
  const isSpy = round.role === "spy";
  const src = isSpy ? images.spy : images[round.location?.id ?? ""];

  return (
    <div className="game-card" aria-live="polite">
      <i />
      <img alt="" src={src} width="300" height="300" />
      <div className="text">
        {isSpy ? "YOU ARE THE SPY!" : <span>{round.location?.title}</span>}
      </div>
    </div>
  );
}
