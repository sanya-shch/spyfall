import { IMAGES } from "../../assets/images";
import { describeRoundEnd, nameOf } from "../../app/text";
import type { RoomView } from "../../core";
import { useI18n } from "../../i18n";

const images = IMAGES as Record<string, string>;

/** What happened in the last round, with the secrets finally revealed. */
export function ResultCard({ view }: { view: RoomView }) {
  const { t, place } = useI18n();
  const summary = view.lastRound;
  if (!summary) return null;
  const nameFor = (id: string) => nameOf(view, id, t("toast.someone"));
  const spies = summary.spyIds.map(nameFor);

  return (
    <section className="panel result" aria-label={t("result.title")}>
      <h2 className="panel-title">{t("result.title")}</h2>
      <p>{describeRoundEnd(summary, nameFor, t)}</p>
      <div className="result-reveal">
        <img
          alt=""
          src={images[summary.location.id]}
          width="96"
          height="96"
          loading="lazy"
        />
        <dl>
          <dt>{t("result.location")}</dt>
          <dd>{place(summary.location.id, summary.location.title)}</dd>
          <dt>{t("result.spy", { count: spies.length })}</dt>
          <dd>{spies.join(", ")}</dd>
        </dl>
      </div>
      {summary.deltas.length > 0 && (
        <ul className="deltas" aria-label={t("result.points")}>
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
