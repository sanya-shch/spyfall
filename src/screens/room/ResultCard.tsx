import { IMAGES } from "../../assets/images";
import { describeRoundEnd, nameOf } from "../../app/text";
import type { RoomView } from "../../core";

const images = IMAGES as Record<string, string>;

/** What happened in the last round, with the secrets finally revealed. */
export function ResultCard({ view }: { view: RoomView }) {
  const summary = view.lastRound;
  if (!summary) return null;
  const nameFor = (id: string) => nameOf(view, id);
  const spies = summary.spyIds.map(nameFor);

  return (
    <section className="panel result" aria-label="Last round">
      <h2 className="panel-title">Last round</h2>
      <p>{describeRoundEnd(summary, nameFor)}</p>
      <div className="result-reveal">
        <img
          alt=""
          src={images[summary.location.id]}
          width="96"
          height="96"
          loading="lazy"
        />
        <dl>
          <dt>Location</dt>
          <dd>{summary.location.title}</dd>
          <dt>{spies.length === 1 ? "Spy" : "Spies"}</dt>
          <dd>{spies.join(", ")}</dd>
        </dl>
      </div>
      {summary.deltas.length > 0 && (
        <ul className="deltas" aria-label="Points earned">
          {summary.deltas.map((d) => (
            <li key={d.playerId}>
              <span>{nameFor(d.playerId)}</span>
              <strong>+{d.delta}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
