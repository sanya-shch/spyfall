import { useMemo, useState } from "react";

import { useSession } from "../../app/hooks";
import type { ActiveSession } from "../../app/live";
import { buildInviteUrl } from "../../app/invite";
import GradientButton from "../../components/GradientButton";
import { ConfirmDialog } from "../../components/Modal";
import { Lobby } from "./Lobby";
import { RoundPanel } from "./RoundPanel";
import { StatusScreen } from "./StatusScreen";
import { VoteDialog } from "./VoteDialog";
import { useRoomToasts } from "./useRoomToasts";

import "./room.css";

interface Props {
  active: ActiveSession;
  onLeave: () => void;
}

/** The whole in-room experience, driven by one session snapshot. */
export function Room({ active, onLeave }: Props) {
  const { session, kind, guest, roomId } = active;
  const snapshot = useSession(session);
  useRoomToasts(snapshot);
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
    return <StatusScreen snapshot={snapshot} guest={guest} onLeave={onLeave} />;
  }

  const hostNow = () => session.hostNow();
  const isHost = kind === "host";

  return (
    <section className="room">
      <h1 className="game-title">SPYFALL</h1>
      <p className="muted room-code">Room {view.code}</p>

      {status === "hostLost" && (
        <p className="banner" role="alert">
          Lost connection to the host. Waiting for them to come back…
        </p>
      )}
      {snapshot.error && status !== "hostLost" && (
        <p className="banner warn" role="status">
          Connection problem: {snapshot.error}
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
          colorOne="#755bea"
          colorTwo="#ff72c0"
          onClick={() => setLeaving(true)}
        >
          {isHost ? "Close room ×" : "Leave ↪"}
        </GradientButton>
      </div>

      <ConfirmDialog
        open={leaving}
        title={isHost ? "Close room" : "Leave game"}
        description={
          isHost
            ? "Close the room? Everyone will be disconnected."
            : "Leave this game? You can join again with the invite link."
        }
        confirmLabel={isHost ? "Close room" : "Leave"}
        onConfirm={onLeave}
        onCancel={() => setLeaving(false)}
      />
    </section>
  );
}
