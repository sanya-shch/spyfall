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
- Host drops: guests show `hostLost` and re-join automatically if the host's
  tab comes back (the in-memory state survives a network blip, not a reload).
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

## What is and is not tested

Covered by automated tests: protocol schemas, the session logic over an
in-memory network (joins, roles and secret hygiene audited on every wire
message, rate limiting, malformed input, grace periods, kicks and bans, the
round clock, host loss and recovery, clock sync), and the Trystero adapter
against a fake room that models verified ids, roles and presence.

**Not covered:** a live Trystero connection (real relays and WebRTC). The
adapter is written against the documented 0.27 API but has not been exercised
end to end. Manual checklist before relying on it:

1. Host creates a room in a normal window; guest opens the invite link in a
   private window (or another device).
2. Both see each other in the lobby; refresh the guest tab and confirm the seat
   is restored.
3. Start a round with three or more browsers; check each sees only their role.
4. Close the host tab: guests show the host-lost state.
5. Test a phone on mobile data to see whether TURN is needed.
