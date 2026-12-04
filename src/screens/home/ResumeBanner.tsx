import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { resumeSession } from "../../app/live";
import { clearSaved, loadSaved, roomCodeOf } from "../../app/saved-session";
import { useActiveSession } from "../../app/session-context";
import { GRADIENTS } from "../../app/palette";
import GradientButton from "../../components/GradientButton";
import { useI18n } from "../../i18n";

export function ResumeBanner() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { begin, active } = useActiveSession();
  const [saved, setSaved] = useState(loadSaved);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (active) {
    return (
      <aside className="resume" aria-label={t("resume.activeTitle")}>
        <h2>{t("resume.activeTitle")}</h2>
        <div className="resume-actions">
          <GradientButton
            colorOne={GRADIENTS.blue.from}
            colorTwo={GRADIENTS.blue.to}
            onClick={() => navigate("/room")}
          >
            {t("resume.return")}
          </GradientButton>
        </div>
      </aside>
    );
  }
  if (!saved) return null;

  async function resume() {
    if (!saved || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      begin(await resumeSession(saved));
      navigate("/room");
    } catch {
      clearSaved();
      setSaved(null);
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <aside className="resume" aria-label={t("resume.title")}>
      <h2>{t("resume.title")}</h2>
      <p>
        {t(saved.kind === "host" ? "resume.host" : "resume.guest", {
          code: roomCodeOf(saved),
        })}
      </p>
      <div className="resume-actions">
        <GradientButton
          colorOne={GRADIENTS.blue.from}
          colorTwo={GRADIENTS.blue.to}
          disabled={busy}
          onClick={resume}
        >
          {busy ? t("resume.restoring") : t("resume.continue")}
        </GradientButton>
        <GradientButton
          colorOne={GRADIENTS.violet.from}
          colorTwo={GRADIENTS.violet.to}
          disabled={busy}
          onClick={() => {
            clearSaved();
            setSaved(null);
          }}
        >
          {t("resume.discard")}
        </GradientButton>
      </div>
      {failed && <p role="alert">{t("resume.failed")}</p>}
    </aside>
  );
}
