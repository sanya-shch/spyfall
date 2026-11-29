import { formatClock } from "../../app/format";
import { useRemainingMs } from "../../app/hooks";
import type { Timer } from "../../core";
import { useI18n } from "../../i18n";

interface Props {
  timer: Timer;
  hostNow: () => number;
  /** Optional accessible name, e.g. "Time left to vote". */
  label?: string;
}

export function RoundTimer({ timer, hostNow, label }: Props) {
  const { t } = useI18n();
  const remaining = useRemainingMs(timer, hostNow);
  const paused = timer.status === "paused";
  return (
    <div
      className={`timer ${paused ? "paused" : ""} ${remaining < 30_000 && !paused ? "urgent" : ""}`}
      role="timer"
      aria-label={label ?? t("round.timer")}
    >
      <span className="time">{formatClock(remaining)}</span>
      {paused && <span className="timer-note">{t("round.paused")}</span>}
    </div>
  );
}
