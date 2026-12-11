import { GRADIENTS } from "../../app/palette";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { useI18n } from "../../i18n";
import GradientButton from "../GradientButton";

import "./style.css";

interface ModalProps {
  open: boolean;
  title: string;
  children: ReactNode;
  // Omit for a dialog that can only be closed by the state that opened it.
  onClose?: () => void;
  // Use the full visual viewport on mobile instead of the bottom-sheet layout.
  mobileFullScreen?: boolean;
}

// Accessible modal on the native <dialog> element: focus is trapped, Escape and
// `aria-modal` come from the platform, and the page behind is inert.
export function Modal({
  open,
  title,
  children,
  onClose,
  mobileFullScreen = false,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { t } = useI18n();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    // `dvh` handles most browsers, while VisualViewport also tracks the
    // actually visible area when the on-screen keyboard opens on mobile.
    const viewport = window.visualViewport;
    const updateViewport = () => {
      if (!viewport) return;
      dialog.style.setProperty("--modal-vv-height", `${viewport.height}px`);
      dialog.style.setProperty("--modal-vv-top", `${viewport.offsetTop}px`);
    };
    updateViewport();
    viewport?.addEventListener("resize", updateViewport);
    viewport?.addEventListener("scroll", updateViewport);

    if (open && !dialog.open) {
      dialog.showModal();
      // showModal() focuses the first control, which can be a decisive button
      // (e.g. "Spy"). Focus the dialog itself so a stray Enter does nothing.
      dialog.focus({ preventScroll: true });
    }
    if (!open && dialog.open) dialog.close();

    return () => {
      viewport?.removeEventListener("resize", updateViewport);
      viewport?.removeEventListener("scroll", updateViewport);
      dialog.style.removeProperty("--modal-vv-height");
      dialog.style.removeProperty("--modal-vv-top");
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`modal${mobileFullScreen ? " modal--mobile-fullscreen" : ""}`}
      tabIndex={-1}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Escape: let the owner decide instead of closing behind its back.
        event.preventDefault();
        onClose?.();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose?.();
      }}
    >
      {open && (
        <div className="modal-content">
          <div className="modal-header">
            <h2 id={titleId}>{title}</h2>
            {onClose && (
              <button
                type="button"
                className="close-btn"
                onClick={onClose}
                aria-label={t("modal.close")}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                >
                  <path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8 2.146 2.854Z" />
                </svg>
              </button>
            )}
          </div>
          <div className="modal-body">{children}</div>
        </div>
      )}
    </dialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="modal-description">{description}</p>
      <div className="modal-actions">
        <GradientButton
          colorOne={GRADIENTS.blue.from}
          colorTwo={GRADIENTS.blue.to}
          onClick={onConfirm}
        >
          {confirmLabel}
        </GradientButton>
        <GradientButton
          colorOne={GRADIENTS.violet.from}
          colorTwo={GRADIENTS.violet.to}
          onClick={onCancel}
        >
          {t("modal.cancel")}
        </GradientButton>
      </div>
    </Modal>
  );
}
