import { GRADIENTS } from "../../app/palette";
import { useState, type FormEvent } from "react";

import { errorText, statusText } from "../../app/text";
import { loadName, saveName } from "../../app/storage";
import CircleButton from "../../components/CircleButton";
import GradientButton from "../../components/GradientButton";
import Input from "../../components/Input";
import Loader from "../../components/Loader";
import { useI18n } from "../../i18n";
import type { GuestSession, SessionSnapshot } from "../../net";

interface Props {
  snapshot: SessionSnapshot;
  guest: GuestSession | undefined;
  onLeave: () => void;
}

/** Everything that is not "you are in the room": waiting, refused, removed, gone. */
export function StatusScreen({ snapshot, guest, onLeave }: Props) {
  const { t } = useI18n();
  const { status, rejection } = snapshot;
  const waiting = status === "connecting" || status === "joining";
  const canRetry =
    guest !== undefined &&
    status === "rejected" &&
    (rejection?.error === "nameTaken" || rejection?.error === "invalidName");

  const message = waiting
    ? t("status.connecting")
    : status === "rejected" && rejection
      ? errorText(t, rejection.error)
      : statusText(t, status);

  return (
    <main className="room status-screen">
      <h1 className="game-title">SPYFALL</h1>
      {waiting && <Loader isFullScreen={false} />}
      <p className="notice" role="status">
        {message}
      </p>
      {snapshot.error && <p className="muted">{snapshot.error}</p>}
      {canRetry && <Retry guest={guest} />}
      <GradientButton
        colorOne={GRADIENTS.violet.from}
        colorTwo={GRADIENTS.violet.to}
        onClick={onLeave}
      >
        {waiting ? t("status.cancel") : t("status.back")}
      </GradientButton>
    </main>
  );
}

function Retry({ guest }: { guest: GuestSession }) {
  const { t } = useI18n();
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
        label={t("status.retryLabel")}
        maxLength={15}
        onChange={setName}
        autoFocus
      />
      <CircleButton type="submit" text={t("status.retry")} />
    </form>
  );
}
