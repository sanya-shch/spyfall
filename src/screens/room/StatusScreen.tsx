import { useState, type FormEvent } from "react";

import { gameErrorText, statusText } from "../../app/text";
import { loadName, saveName } from "../../app/storage";
import CircleButton from "../../components/CircleButton";
import Input from "../../components/Input";
import Loader from "../../components/Loader";
import GradientButton from "../../components/GradientButton";
import type { GuestSession, SessionSnapshot } from "../../net";

interface Props {
  snapshot: SessionSnapshot;
  guest: GuestSession | undefined;
  onLeave: () => void;
}

/** Everything that is not "you are in the room": waiting, refused, removed, gone. */
export function StatusScreen({ snapshot, guest, onLeave }: Props) {
  const { status, rejection } = snapshot;
  const waiting = status === "connecting" || status === "joining";
  const canRetry =
    guest !== undefined &&
    status === "rejected" &&
    (rejection?.error === "nameTaken" || rejection?.error === "invalidName");

  const message = waiting
    ? "Looking for the host… If this takes long, ask them to keep their tab open."
    : status === "rejected" && rejection
      ? gameErrorText[rejection.error]
      : (statusText[status] ?? "Something went wrong.");

  return (
    <section className="room status-screen">
      <h1 className="game-title">SPYFALL</h1>
      {waiting && <Loader isFullScreen={false} />}
      <p className="notice" role="status">
        {message}
      </p>
      {snapshot.error && <p className="muted">{snapshot.error}</p>}
      {canRetry && <Retry guest={guest} />}
      <GradientButton colorOne="#755bea" colorTwo="#ff72c0" onClick={onLeave}>
        {waiting ? "Cancel" : "Back to start"}
      </GradientButton>
    </section>
  );
}

function Retry({ guest }: { guest: GuestSession }) {
  const [name, setName] = useState(loadName);

  function submit(event: FormEvent) {
    event.preventDefault();
    saveName(name.trim());
    guest.join(name);
  }

  return (
    <form onSubmit={submit} className="retry">
      <Input
        value={name}
        label="another name"
        maxLength={15}
        onChange={setName}
        autoFocus
      />
      <CircleButton type="submit" text="Try again" />
    </form>
  );
}
