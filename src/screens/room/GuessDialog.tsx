import { useState } from "react";

import GradientButton from "../../components/GradientButton";
import { Modal } from "../../components/Modal";
import type { LocationRef } from "../../core";

interface Props {
  open: boolean;
  locations: readonly LocationRef[];
  onGuess: (locationId: string) => void;
  onClose: () => void;
}

/** The spy's all-in move: name the location now, and win or lose the round. */
export function GuessDialog({ open, locations, onGuess, onClose }: Props) {
  const [selected, setSelected] = useState<LocationRef | null>(null);

  const close = () => {
    setSelected(null);
    onClose();
  };

  return (
    <Modal open={open} title="Where are we?" onClose={close}>
      {selected ? (
        <>
          <p className="modal-description">
            Guess “{selected.title}”? If you are wrong, the civilians win the
            round.
          </p>
          <div className="modal-actions">
            <GradientButton
              colorOne="#0162c8"
              colorTwo="#55e7fc"
              onClick={() => {
                onGuess(selected.id);
                close();
              }}
            >
              Yes, guess
            </GradientButton>
            <GradientButton
              colorOne="#755bea"
              colorTwo="#ff72c0"
              onClick={() => setSelected(null)}
            >
              Back
            </GradientButton>
          </div>
        </>
      ) : (
        <ul className="guess-list">
          {locations.map((location) => (
            <li key={location.id}>
              <button type="button" onClick={() => setSelected(location)}>
                {location.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
