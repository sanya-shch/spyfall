import { formatClock } from "../../app/format";
import { useRemainingMs } from "../../app/hooks";
import type { Timer } from "../../core";

interface Props {
  timer: Timer;
  hostNow: () => number;
  /** Optional caption, e.g. "vote closes in". */
  label?: string;
}

export function RoundTimer({ timer, hostNow, label }: Props) {
  const remaining = useRemainingMs(timer, hostNow);
  const paused = timer.status === "paused";
  return (
    <div
      className={`timer ${paused ? "paused" : ""} ${remaining < 30_000 && !paused ? "urgent" : ""}`}
      role="timer"
      aria-label={label ?? "Time left in the round"}
    >
      <span className="time">{formatClock(remaining)}</span>
      {paused && <span className="timer-note">paused</span>}
    </div>
  );
}
