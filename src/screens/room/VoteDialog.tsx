import { GRADIENTS } from "../../app/palette";
import { nameOf } from "../../app/text";
import GradientButton from "../../components/GradientButton";
import { Modal } from "../../components/Modal";
import type { Ballot, RoomView } from "../../core";
import { useI18n } from "../../i18n";
import { RoundTimer } from "./RoundTimer";

interface Props {
  view: RoomView;
  hostNow: () => number;
  onVote: (ballot: Ballot) => void;
}

/**
 * Open for as long as the room is in the voting phase. It has no close button
 * on purpose: the vote ends when everyone has voted or the host clock closes it,
 * so it can never be left hanging on someone's screen.
 */
export function VoteDialog({ view, hostNow, onVote }: Props) {
  const { t } = useI18n();
  const { vote, round } = view;
  const open = view.phase === "voting" && vote !== null && round !== null;
  if (!open) {
    return (
      <Modal open={false} title="">
        {null}
      </Modal>
    );
  }

  const who = (id: string) => nameOf(view, id, t("toast.someone"));
  const accused = who(vote.accusedId);
  const isAccused = view.you === vote.accusedId;
  const isParticipant = round.participants.includes(view.you);
  const myBallot = vote.ballots.find((b) => b.voterId === view.you);
  const voters = round.participants.filter((id) => id !== vote.accusedId);
  const ballotText = (ballot: Ballot) =>
    t(ballot === "spy" ? "vote.spy" : "vote.notSpy");

  return (
    <Modal open title={t("vote.title", { name: accused })}>
      <p className="modal-description">
        {t("vote.description", {
          accuser: who(vote.accuserId),
          accused,
        })}
      </p>

      <RoundTimer
        timer={{ status: "running", deadlineAt: vote.deadlineAt }}
        hostNow={hostNow}
        label={t("vote.timer")}
      />

      <ul className="ballots" aria-label={t("vote.list")}>
        {voters.map((id) => {
          const ballot = vote.ballots.find((b) => b.voterId === id)?.ballot;
          return (
            <li key={id}>
              <span>{who(id)}</span>
              <span className={`ballot ${ballot ?? "pending"}`}>
                {ballot ? ballotText(ballot) : t("vote.pending")}
              </span>
            </li>
          );
        })}
      </ul>

      {isAccused ? (
        <p className="notice">{t("vote.accused")}</p>
      ) : !isParticipant ? (
        <p className="notice">{t("vote.spectator")}</p>
      ) : myBallot ? (
        <p className="notice" role="status">
          {t("vote.voted", { ballot: ballotText(myBallot.ballot) })}
        </p>
      ) : (
        <div className="modal-actions">
          <GradientButton
            colorOne={GRADIENTS.red.from}
            colorTwo={GRADIENTS.red.to}
            onClick={() => onVote("spy")}
          >
            {t("vote.buttonSpy")}
          </GradientButton>
          <GradientButton
            colorOne={GRADIENTS.blue.from}
            colorTwo={GRADIENTS.blue.to}
            onClick={() => onVote("not_spy")}
          >
            {t("vote.buttonNotSpy")}
          </GradientButton>
        </div>
      )}
    </Modal>
  );
}
