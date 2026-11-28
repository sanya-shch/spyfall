import { nameOf } from "../../app/text";
import { RoundTimer } from "./RoundTimer";
import GradientButton from "../../components/GradientButton";
import { Modal } from "../../components/Modal";
import type { Ballot, RoomView } from "../../core";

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
  const { vote, round } = view;
  const open = view.phase === "voting" && vote !== null && round !== null;
  if (!open)
    return (
      <Modal open={false} title="Vote">
        {null}
      </Modal>
    );

  const accused = nameOf(view, vote.accusedId);
  const accuser = nameOf(view, vote.accuserId);
  const isAccused = view.you === vote.accusedId;
  const isParticipant = round.participants.includes(view.you);
  const myBallot = vote.ballots.find((b) => b.voterId === view.you);
  const voters = round.participants.filter((id) => id !== vote.accusedId);

  return (
    <Modal open title={`Is ${accused} the spy?`}>
      <p className="modal-description">
        {accuser} put {accused} to the vote. The vote only passes if everyone
        says “spy”.
      </p>

      <RoundTimer
        timer={{ status: "running", deadlineAt: vote.deadlineAt }}
        hostNow={hostNow}
        label="Time left to vote"
      />

      <ul className="ballots" aria-label="Votes">
        {voters.map((id) => {
          const ballot = vote.ballots.find((b) => b.voterId === id)?.ballot;
          return (
            <li key={id}>
              <span>{nameOf(view, id)}</span>
              <span className={`ballot ${ballot ?? "pending"}`}>
                {ballot === "spy"
                  ? "spy"
                  : ballot === "not_spy"
                    ? "not a spy"
                    : "…"}
              </span>
            </li>
          );
        })}
      </ul>

      {isAccused ? (
        <p className="notice">Everyone is voting on you. Stay calm. 😅</p>
      ) : !isParticipant ? (
        <p className="notice">Watching this one from the sidelines.</p>
      ) : myBallot ? (
        <p className="notice" role="status">
          You voted “{myBallot.ballot === "spy" ? "spy" : "not a spy"}”. Waiting
          for the others…
        </p>
      ) : (
        <div className="modal-actions">
          <GradientButton
            colorOne="#f06966"
            colorTwo="#ca3e47"
            onClick={() => onVote("spy")}
          >
            Spy
          </GradientButton>
          <GradientButton
            colorOne="#0162c8"
            colorTwo="#55e7fc"
            onClick={() => onVote("not_spy")}
          >
            Not a spy
          </GradientButton>
        </div>
      )}
    </Modal>
  );
}
