import { GRADIENTS } from "../../app/palette";
import { useMemo, useState } from "react";

import { useSession } from "../../app/hooks";
import type { ActiveSession } from "../../app/live";
import { buildInviteUrl } from "../../app/invite";
import { useWakeLock } from "../../app/wake-lock";
import GradientButton from "../../components/GradientButton";
import { ConfirmDialog } from "../../components/Modal";
import { useI18n } from "../../i18n";
import { Lobby } from "./Lobby";
import { RoundPanel } from "./RoundPanel";
import { StatusScreen } from "./StatusScreen";
import { VoteDialog } from "./VoteDialog";
import { useRoomFeedback } from "./useRoomFeedback";
import { useRoomToasts } from "./useRoomToasts";

import "./room.css";

interface Props {
  active: ActiveSession;
  onLeave: () => void;
}

export function Room({ active, onLeave }: Props) {
  const { session, kind, guest, roomId } = active;
  const { t } = useI18n();
  const snapshot = useSession(session);
  useRoomToasts(snapshot);
  useRoomFeedback(snapshot);
  useWakeLock();
  const [leaving, setLeaving] = useState(false);
  const online = useMemo(() => new Set(snapshot.online), [snapshot.online]);
  const { view, status } = snapshot;

  const blocked =
    view === null ||
    status === "kicked" ||
    status === "left" ||
    status === "closed" ||
    status === "rejected";
  if (blocked) {
    return (
      <StatusScreen
        snapshot={snapshot}
        guest={guest}
        onLeave={onLeave}
        onRetry={() => window.location.reload()}
      />
    );
  }

  const hostNow = () => session.hostNow();
  const isHost = kind === "host";

  return (
    <main className="room">
      <h1 className="game-title">SPYFALL</h1>
      <p className="muted room-code">{t("room.code", { code: view.code })}</p>

      {status === "hostLost" && (
        <p className="banner" role="alert">
          {t("room.hostLost")}
        </p>
      )}
      {snapshot.error && status !== "hostLost" && (
        <p className="banner warn" role="status">
          {t("room.problem", { error: snapshot.error })}
        </p>
      )}

      {view.phase === "lobby" ? (
        <Lobby
          view={view}
          online={online}
          inviteUrl={buildInviteUrl(roomId)}
          send={session.send}
        />
      ) : (
        <RoundPanel
          key={view.round?.startedAt}
          view={view}
          online={online}
          hostNow={hostNow}
          send={session.send}
        />
      )}

      <VoteDialog
        view={view}
        hostNow={hostNow}
        onVote={(ballot) => session.send({ type: "castVote", ballot })}
      />

      <div className="actions">
        <GradientButton
          colorOne={GRADIENTS.violet.from}
          colorTwo={GRADIENTS.violet.to}
          onClick={() => setLeaving(true)}
        >
          {t(isHost ? "room.closeRoom" : "room.leave")}
        </GradientButton>
      </div>

      <ConfirmDialog
        open={leaving}
        title={t(isHost ? "room.closeTitle" : "room.leaveTitle")}
        description={t(
          isHost ? "room.closeDescription" : "room.leaveDescription"
        )}
        confirmLabel={t(isHost ? "room.closeConfirm" : "room.leaveConfirm")}
        onConfirm={onLeave}
        onCancel={() => setLeaving(false)}
      />
    </main>
  );
}
