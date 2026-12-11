import { GRADIENTS } from "../../app/palette";
import { IMAGES } from "../../assets/images";
import { useState } from "react";

import GradientButton from "../../components/GradientButton";
import { Modal } from "../../components/Modal";
import type { LocationRef } from "../../core";
import { useI18n } from "../../i18n";

interface Props {
  open: boolean;
  locations: readonly LocationRef[];
  onGuess: (locationId: string) => void;
  onClose: () => void;
}

// The spy's all-in move: name the location now, and win or lose the round.
export function GuessDialog({ open, locations, onGuess, onClose }: Props) {
  const { t, place, locale } = useI18n();
  const [selected, setSelected] = useState<LocationRef | null>(null);

  const close = () => {
    setSelected(null);
    onClose();
  };

  // Show names in the player's language and sort them so they are easy to scan.
  const options = locations
    .map((location) => ({
      location,
      title: place(location.id, location.title),
    }))
    .sort((a, b) => a.title.localeCompare(b.title, locale));

  return (
    <Modal
      open={open}
      title={t("guess.title")}
      onClose={close}
      mobileFullScreen
    >
      {selected ? (
        <>
          <div className="guess-confirm-card">
            <img src={(IMAGES as Record<string, string>)[selected.id]} alt="" />
            <p className="modal-description">
              {t("guess.confirm", {
                place: place(selected.id, selected.title),
              })}
            </p>
          </div>
          <div className="modal-actions">
            <GradientButton
              colorOne={GRADIENTS.blue.from}
              colorTwo={GRADIENTS.blue.to}
              onClick={() => {
                onGuess(selected.id);
                close();
              }}
            >
              {t("guess.yes")}
            </GradientButton>
            <GradientButton
              colorOne={GRADIENTS.violet.from}
              colorTwo={GRADIENTS.violet.to}
              onClick={() => setSelected(null)}
            >
              {t("guess.back")}
            </GradientButton>
          </div>
        </>
      ) : (
        <ul className="guess-list">
          {options.map(({ location, title }) => (
            <li key={location.id}>
              <button
                type="button"
                className="guess-card"
                onClick={() => setSelected(location)}
              >
                <span className="guess-card-image">
                  <img
                    src={(IMAGES as Record<string, string>)[location.id]}
                    alt=""
                    loading="lazy"
                  />
                </span>
                <span className="guess-card-title">{title}</span>
                <span className="guess-card-hint" aria-hidden="true">
                  ↗
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
