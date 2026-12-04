import { GRADIENTS } from "../../app/palette";
import { useEffect, useState, type FormEvent } from "react";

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
  // Offered when finding the host takes suspiciously long.
  onRetry?: () => void;
}

// How long to look for the host before suggesting that something is wrong.
export const SLOW_AFTER_MS = 15_000;

// Everything except "you are in the room": waiting, refused, removed, gone.
export function StatusScreen({ snapshot, guest, onLeave, onRetry }: Props) {
  const { t } = useI18n();
  const { status, rejection } = snapshot;
  const waiting = status === "connecting" || status === "joining";
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return setSlow(false);
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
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
      {waiting && slow && (
        <>
          <p className="notice" role="status">
            {t("status.slow")}
          </p>
          {onRetry && (
            <GradientButton
              colorOne={GRADIENTS.blue.from}
              colorTwo={GRADIENTS.blue.to}
              onClick={onRetry}
            >
              {t("status.reconnect")}
            </GradientButton>
          )}
        </>
      )}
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
