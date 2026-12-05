import { feedback, useFeedbackEnabled } from "../../app/feedback";
import { useI18n } from "../../i18n";

import "./style.css";

export function SoundToggle() {
  const { t } = useI18n();
  const enabled = useFeedbackEnabled();

  return (
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={enabled}
      aria-label={t("feedback.label")}
      title={t(enabled ? "feedback.on" : "feedback.off")}
      onClick={() => {
        // This click is the user gesture that lets the browser start audio.
        feedback.unlock();
        feedback.setEnabled(!enabled);
        if (!enabled) feedback.play("join");
      }}
    >
      <span aria-hidden="true">{enabled ? "🔊" : "🔇"}</span>
    </button>
  );
}
