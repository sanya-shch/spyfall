import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { sanitizeName } from "../../core";

import { StartError, hostRoom } from "../../app/live";
import { useActiveSession } from "../../app/session-context";
import { loadName, saveName } from "../../app/storage";
import { errorText } from "../../app/text";
import CircleButton from "../../components/CircleButton";
import Input from "../../components/Input";
import { useI18n } from "../../i18n";

import "../entry.css";

const HostScreen = () => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const { begin } = useActiveSession();
  const [name, setName] = useState(loadName);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (sanitizeName(name) === null) {
      setError(errorText(t, "invalidName"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const active = await hostRoom(name);
      saveName(name.trim());
      begin(active);
      navigate("/room", { replace: true });
    } catch (cause) {
      setBusy(false);
      setError(
        cause instanceof StartError && cause.reason === "invalidName"
          ? errorText(t, "invalidName")
          : t("entry.networkError")
      );
    }
  }

  return (
    <section className="entry-page">
      <h1 className="game-title">
        <button className="game-title" onClick={() => navigate("/")}>
          SPYFALL
        </button>
      </h1>
      <form onSubmit={submit}>
        <Input
          value={name}
          label={t("entry.username")}
          maxLength={15}
          onChange={(value) => {
            setName(value);
            setError("");
          }}
          autoFocus
        />
        <CircleButton
          type="submit"
          disabled={busy}
          text={busy ? t("entry.creating") : t("entry.create")}
          svg={
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z" />
            </svg>
          }
        />
      </form>
      <p className={`info ${error ? "error" : ""}`} role="status">
        {error || t("entry.minPlayers")}
      </p>
    </section>
  );
};

export default HostScreen;
