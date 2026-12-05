import { useEffect, useRef } from "react";

import { cueFor, feedback } from "../../app/feedback";
import type { SessionSnapshot } from "../../net";

// Plays a sound (and buzzes, where the device can) for session events.
export function useRoomFeedback(snapshot: SessionSnapshot): void {
  const { events, eventSeq, view } = snapshot;
  // Events already in the first snapshot are history (e.g. after a reload).
  const handled = useRef(eventSeq);
  const you = view?.you;

  useEffect(() => {
    if (eventSeq === handled.current) return;
    handled.current = eventSeq;
    // One cue per update: several events at once would play over each other.
    for (const event of events) {
      const cue = cueFor(event, you);
      if (cue) {
        feedback.play(cue);
        break;
      }
    }
  }, [events, eventSeq, you]);
}
