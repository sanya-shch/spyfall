/**
 * Estimates the host's clock from ping/pong samples (NTP-style). The sample
 * with the smallest round trip is the most trustworthy, so it wins.
 */
export interface ClockSync {
  /** One ping/pong exchange: local send time, local receive time, host time. */
  addSample(sentAt: number, receivedAt: number, hostNow: number): void;
  /** A one-way timestamp (no RTT): only used until a real sample arrives. */
  addRough(hostNow: number, receivedAt: number): void;
  offset(): number;
  hostNow(localNow: number): number;
}

export function createClockSync(maxSamples = 8): ClockSync {
  const samples: { offset: number; rtt: number }[] = [];
  let rough: number | null = null;

  const best = () =>
    samples.reduce<{ offset: number; rtt: number } | null>(
      (acc, s) => (acc === null || s.rtt < acc.rtt ? s : acc),
      null
    );

  const offset = () => best()?.offset ?? rough ?? 0;

  return {
    addSample(sentAt, receivedAt, hostNow) {
      const rtt = receivedAt - sentAt;
      if (!Number.isFinite(rtt) || rtt < 0) return;
      samples.push({ offset: hostNow - (sentAt + rtt / 2), rtt });
      if (samples.length > maxSamples) samples.shift();
    },
    addRough(hostNow, receivedAt) {
      if (samples.length === 0) rough = hostNow - receivedAt;
    },
    offset,
    hostNow: (localNow) => localNow + offset(),
  };
}
