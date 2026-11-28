import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { sanitizeName } from "../../core";

import { isInviteId, parseInvite } from "../../app/invite";
import { StartError, joinRoom } from "../../app/live";
import { useActiveSession } from "../../app/session-context";
import { loadName, saveName } from "../../app/storage";
import { gameErrorText } from "../../app/text";
import CircleButton from "../../components/CircleButton";
import Input from "../../components/Input";

import "../entry.css";

const arrow = (
  <svg width="16px" height="16px" viewBox="0 0 13 10" aria-hidden="true">
    <path d="M1,5 L11,5" />
    <polyline points="8 1 12 5 8 9" />
  </svg>
);

/** `/join`: paste an invite. `/join/:roomId`: pick a name and enter. */
const JoinScreen = () => {
  const { roomId = "" } = useParams();
  const navigate = useNavigate();

  const title = (
    <h1 className="game-title">
      <button className="game-title" onClick={() => navigate("/")}>
        SPYFALL
      </button>
    </h1>
  );

  return (
    <section className="entry-page">
      {title}
      {roomId === "" ? (
        <PasteInvite />
      ) : isInviteId(roomId) ? (
        <EnterName roomId={roomId} />
      ) : (
        <div className="stack">
          <p className="info error" role="alert">
            This invite link is not valid.
          </p>
          <Link to="/join">Paste another invite</Link>
        </div>
      )}
    </section>
  );
};

function PasteInvite() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const id = parseInvite(text);
    if (id === null) {
      setError("That does not look like an invite link.");
      return;
    }
    navigate(`/join/${encodeURIComponent(id)}`);
  }

  return (
    <>
      <form onSubmit={submit}>
        <Input
          value={text}
          label="invite link"
          onChange={(value) => {
            setText(value);
            setError("");
          }}
          autoFocus
        />
        <CircleButton type="submit" text="Continue" svg={arrow} />
      </form>
      <p className={`info ${error ? "error" : ""}`} role="status">
        {error || "ask the host for the invite link"}
      </p>
    </>
  );
}

function EnterName({ roomId }: { roomId: string }) {
  const navigate = useNavigate();
  const { begin } = useActiveSession();
  const [name, setName] = useState(loadName);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (sanitizeName(name) === null) {
      setError(gameErrorText.invalidName);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const active = await joinRoom(roomId, name);
      saveName(name.trim());
      begin(active);
      navigate("/room", { replace: true });
    } catch (cause) {
      setBusy(false);
      setError(
        cause instanceof StartError && cause.reason === "invalidName"
          ? gameErrorText.invalidName
          : "Could not reach the connection network. Check your internet and try again."
      );
    }
  }

  return (
    <>
      <form onSubmit={submit}>
        <Input
          value={name}
          label="username"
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
          text={busy ? "Joining…" : "Join Game"}
          svg={arrow}
        />
      </form>
      <p className={`info ${error ? "error" : ""}`} role="status">
        {error || "choose the name your friends will see"}
      </p>
    </>
  );
}

export default JoinScreen;
