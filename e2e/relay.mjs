/**
 * A tiny in-memory Nostr relay (NIP-01 subset) so end-to-end tests can run
 * Trystero's real signalling without the internet. Not for production use:
 * it keeps everything in memory and does not verify signatures.
 *
 * Usage: node e2e/relay.mjs [port]
 */
import { WebSocketServer } from "ws";

export function startRelay(port = 7777) {
  const events = [];
  const subscriptions = new Map(); // socket -> Map(subId -> filters)
  /** Message counts by type, printed every few seconds when RELAY_DEBUG is set. */
  const stats = { connections: 0 };
  if (process.env.RELAY_DEBUG) {
    setInterval(
      () => console.log("relay:", JSON.stringify(stats)),
      3000
    ).unref();
  }

  const matches = (event, filter) => {
    if (filter.kinds && !filter.kinds.includes(event.kind)) return false;
    if (filter.ids && !filter.ids.includes(event.id)) return false;
    if (filter.authors && !filter.authors.includes(event.pubkey)) return false;
    if (filter.since && event.created_at < filter.since) return false;
    if (filter.until && event.created_at > filter.until) return false;
    for (const [key, values] of Object.entries(filter)) {
      if (!key.startsWith("#")) continue;
      const name = key.slice(1);
      const has = event.tags.some(
        (t) => t[0] === name && values.includes(t[1])
      );
      if (!has) return false;
    }
    return true;
  };

  const server = new WebSocketServer({ port });
  server.on("connection", (socket) => {
    const subs = new Map();
    subscriptions.set(socket, subs);
    stats.connections += 1;

    socket.on("message", (raw) => {
      let message;
      try {
        message = JSON.parse(String(raw));
      } catch {
        return;
      }
      const [type, ...rest] = message;
      stats[type] = (stats[type] ?? 0) + 1;

      if (type === "EVENT") {
        const event = rest[0];
        events.push(event);
        if (events.length > 5000) events.shift();
        socket.send(JSON.stringify(["OK", event.id, true, ""]));
        for (const [other, otherSubs] of subscriptions) {
          for (const [subId, filters] of otherSubs) {
            if (filters.some((f) => matches(event, f))) {
              other.send(JSON.stringify(["EVENT", subId, event]));
            }
          }
        }
      } else if (type === "REQ") {
        const [subId, ...filters] = rest;
        subs.set(subId, filters);
        for (const event of events) {
          if (filters.some((f) => matches(event, f))) {
            socket.send(JSON.stringify(["EVENT", subId, event]));
          }
        }
        socket.send(JSON.stringify(["EOSE", subId]));
      } else if (type === "CLOSE") {
        subs.delete(rest[0]);
      }
    });
    socket.on("close", () => subscriptions.delete(socket));
  });

  return {
    port,
    close: () =>
      new Promise((resolve) => {
        for (const socket of server.clients) socket.terminate();
        server.close(() => resolve());
      }),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.argv[2] ?? 7777);
  startRelay(port);
  console.log(`test relay listening on ws://localhost:${port}`);
}
