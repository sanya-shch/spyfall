import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { useSession } from "../../app/hooks";
import { type ActiveSession, resumeSession } from "../../app/live";
import { clearSaved, loadSaved, saveGuest } from "../../app/saved-session";
import { useActiveSession } from "../../app/session-context";
import GradientButton from "../../components/GradientButton";
import Loader from "../../components/Loader";
import { GRADIENTS } from "../../app/palette";
import { useI18n } from "../../i18n";
import { Room } from "./Room";

// Route wrapper. With a live session it shows the room; after a page reload
// there is none, so a saved game (if any) is picked back up before giving up.
const RoomScreen = () => {
  const { active } = useActiveSession();
  if (active) return <LiveRoom active={active} />;
  const saved = loadSaved();
  return saved ? <Restore /> : <Navigate to="/" replace />;
};

function LiveRoom({ active }: { active: ActiveSession }) {
  const { end } = useActiveSession();
  const navigate = useNavigate();
  const snapshot = useSession(active.session);
  const { status, view } = snapshot;

  // Remember where to come back to. A guest's saved name follows what the host
  // actually accepted; every way of being out of the room forgets the game.
  const you = view?.players.find((p) => p.id === view.you)?.name;
  useEffect(() => {
    if (status === "joined" && active.kind === "guest" && you) {
      saveGuest(active.roomId, you);
    }
    // Only a guest is told it is out. For a host, "closed" also happens when the
    // page unloads (reload!), and that is exactly when the game must be kept.
    if (
      active.kind === "guest" &&
      ["kicked", "left", "closed", "rejected"].includes(status)
    ) {
      clearSaved();
    }
  }, [status, you, active.kind, active.roomId]);

  const leave = () => {
    active.session.send({ type: "leave" });
    void end().then(() => navigate("/", { replace: true }));
  };

  return <Room active={active} onLeave={leave} />;
}

function Restore() {
  const { t } = useI18n();
  const { begin } = useActiveSession();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const saved = loadSaved();
    if (!saved) return void navigate("/", { replace: true });
    resumeSession(saved).then(
      (active) => {
        if (cancelled.current) void active.session.close();
        else begin(active);
      },
      () => {
        clearSaved();
        if (!cancelled.current) setFailed(true);
      }
    );
  }, [begin, navigate]);

  const home = () => {
    cancelled.current = true;
    clearSaved();
    navigate("/", { replace: true });
  };

  return (
    <main className="room status-screen">
      <h1 className="game-title">SPYFALL</h1>
      {!failed && <Loader isFullScreen={false} />}
      <p className="notice" role="status">
        {t(failed ? "resume.failed" : "resume.restoring")}
      </p>
      <GradientButton
        colorOne={GRADIENTS.violet.from}
        colorTwo={GRADIENTS.violet.to}
        onClick={home}
      >
        {t(failed ? "status.back" : "status.cancel")}
      </GradientButton>
    </main>
  );
}

export default RoomScreen;
