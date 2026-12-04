# Networking

The game is peer-to-peer. One browser is the **host**: it holds the only copy of
the full game state and acts as the referee. Everyone else is a **guest**. There
is no server; [Trystero](https://github.com/dmotz/trystero) (WebRTC, signalled
over public Nostr relays) connects the browsers.

```mermaid
flowchart LR
    G1[Guest] -- intent --> H((Host))
    G2[Guest] -- intent --> H
    H -- "own view (state)" --> G1
    H -- "own view (state)" --> G2
    H --- C[core reducer]
```

## Layers

| Module                          | Responsibility                                                             |
| ------------------------------- | -------------------------------------------------------------------------- |
| `core/`                         | Pure rules: reducer, dealer, per-player views.                             |
| `net/protocol.ts`               | zod schemas for every message, `v: 1`.                                     |
| `net/transport.ts`              | The port: `HostTransport` / `GuestTransport`, verified ids, JSON in/out.   |
| `net/trystero.ts`               | Real adapter. Loaded lazily (`import("trystero")`).                        |
| `net/memory-transport.ts`       | In-process network: tests, demos, local hot-seat.                          |
| `net/host.ts` / `net/guest.ts`  | Sessions. Both expose the same `Session` (subscribe + immutable snapshot). |
| `net/clock.ts`, `clock-sync.ts` | Injected time; NTP-style estimate of the host clock for the round timer.   |

`Session` has the shape React's `useSyncExternalStore` wants, so the UI never
needs to know whether it is the host.

## Identity

- A player's id is Trystero's **verified `userId`**: derived from a public key
  and proven during the WebRTC handshake, so nobody can speak as another
  player. It persists per device (IndexedDB), which is what lets a player
  refresh the page and get their seat back.
- The host is pinned by the invite id. `roles({ selfAsAdmin: true })` makes the
  room id `CODE~<hostUserId>`; guests join that full id and the library checks
  that only the holder of that key is `admin`.
- The state channel (`fromHost`) is declared `roles: "admin"` on both sides,
  and the adapter additionally pins the sender id, so a guest cannot forge
  room state even if the library check were bypassed.

## Protocol

Guest → host: `join {name}`, `intent {…}`, `ping {n}`. Host → guest:
`state {seq, view, online, events, hostNow}`, `rejected {error}`, `pong`,
`kicked`, `left`, `closed`.

- Intents carry **no identity, time or deal**: schemas are strict, so
  `by`/`at`/`deal` are rejected. The host stamps identity from the transport,
  time from its clock, and draws the deal itself.
- `timeUp` and `closeVote` are not intents. Only the host's own clock ends a
  round or a stalled vote.
- `state` messages are ordered by `seq`; guests drop anything not newer. A
  rejoin resets the sequence.
- Every guest message is rate limited (token bucket, 40 burst / 20 per second),
  schema-validated and size-capped (`maxReceiveBytes` 64 KB); garbage is dropped
  without a reply, so it cannot be used for amplification.

## Connection handling

- A guest that drops keeps its seat for 30 s (`graceMs`). Returning restores the
  same role, points and view; staying away removes the player, which can cancel
  a round (spy gone, fewer than three left).
- **Reloading the host's page.** The host saves the full room state (validated
  by a schema and the game's invariants when it is read back) after every
  change. On reload it resumes the same room under the same verified identity,
  so the invite link still works and guests reconnect by themselves. Time spent
  away does not count against the round or an open vote (`rebaseTime`); anyone
  who does not return within the grace period loses their seat. Saved games are
  forgotten after 3 hours or when the host leaves on purpose.
- A guest's page reload simply joins again with the same identity and name.
- Host drops: guests show `hostLost` and re-join automatically when the host
  comes back.
- **Goodbyes.** `closed` and `kicked` are sent first and the connection is torn
  down only after the send completes plus a short grace (`FAREWELL_MS`).
  Closing in the same tick can drop the very message: this was found by the
  end-to-end tests, not by the in-memory ones.
- Kick = `kicked` message + library-level ban. Banned players are refused at the
  transport; the ban follows the `userId`.

## Threat model and honest limits

- **The host is trusted.** It sees every secret and could cheat. Mitigation, if
  wanted later: publish `hash(spy + location + salt)` at round start and reveal
  at the end.
- **The invite link is the credential.** Anyone with it can join (up to 12).
  There are no typed short codes: the host key must be in the room id.
- **A ban is per identity.** Clearing site data creates a new identity; there is
  no way to do better without a server.
- **Public relays are best effort**, and strict NATs / CGNAT (common on mobile
  networks) need a TURN server. `createTrysteroHostTransport` already accepts
  `rtcConfig` / `turnConfig`; shipping working TURN credentials is a separate
  step.
- **The host is a single point of failure.** If the host closes the tab the room
  ends; state is not persisted yet.
- **Local testing**: tabs of one browser profile share a `userId`. Use a private
  window or pass `identity: "none"`.

## What is tested

- Protocol schemas, the session logic over an in-memory network (joins, roles
  and secret hygiene audited on every wire message, rate limiting, malformed
  input, grace periods, resume, goodbyes, kicks and bans, the round clock,
  clock sync) and the Trystero adapter against a fake room.
- **End to end, against the real library**: `npm run e2e` starts a local Nostr
  relay (`e2e/relay.mjs`) and the app, then drives several real browser
  contexts (each with its own identity) through the scenarios listed in the
  README. Real WebRTC, real verified identities, real roles.

The end-to-end run starts with a **preflight**: two peer connections in one
page must exchange a message. If that fails the whole run stops with an
explanation (no network address, or a blocked local network such as macOS's
Local Network permission), because every scenario depends on it. Players can hit
the same wall in real life (VPNs, strict networks), which is why a guest who
cannot find the host for 15 s is told so and offered "Try again" (a reload that
rejoins the saved seat), and why a TURN server is on the publishing checklist.

Still worth checking by hand, because they depend on networks the tests cannot
reproduce: a phone on mobile data (TURN), Safari/iOS and Firefox, and the
public relays. See `docs/publishing.md`.
