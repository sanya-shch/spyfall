import { IMAGES } from "../../assets/images";
import type { RoundView } from "../../core";
import { useI18n } from "../../i18n";

const images = IMAGES as Record<string, string>;

export function GameCard({ round }: { round: RoundView }) {
  const { t, place } = useI18n();
  if (round.role === "spectator") {
    return (
      <p className="notice" role="status">
        {t("round.spectator")}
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
        {isSpy ? (
          t("round.spyCard")
        ) : (
          <span>
            {round.location
              ? place(round.location.id, round.location.title)
              : ""}
          </span>
        )}
      </div>
    </div>
  );
}
