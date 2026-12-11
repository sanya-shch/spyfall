# Spyfall

A browser version of the party game **Spyfall**: everyone but one player knows
the secret location, and the spy has to find out where they are before the
others expose them. Play with friends in a few clicks, no account and no
server: the browsers talk to each other directly.

![home](docs/screenshots/home.png)
![room-setup](docs/screenshots/room-setup.png)
![round-spy](docs/screenshots/round-spy.png)

## How to play

1. One player clicks **Host game**, enters a name and shares the invite link
   (copy, native share or QR code).
2. Friends open the link, pick a name and join (3–12 players).
3. The host starts a round. Everyone sees the location except the spy.
4. Ask each other questions. Put someone to the vote if you suspect them: the
   vote only passes if **everyone** says "spy". The spy can end the round by
   naming the location.

| Outcome                        | Points                         |
| ------------------------------ | ------------------------------ |
| Time runs out                  | spy +2                         |
| Unanimous vote catches the spy | accuser +2, other civilians +1 |
| Unanimous vote on an innocent  | spy +4                         |
| Spy names the location         | spy +4                         |
| Spy guesses wrong              | civilians +1                   |

Full rules, deliberate changes from v1 and the state machine:
[docs/game-rules.md](docs/game-rules.md).

## How it works

```
 guests ── intent ──▶ HOST (referee, holds the only full state)
 guests ◀─ own view ─ HOST ── pure reducer in src/core
```

- **`src/core`**: the game as a pure TypeScript state machine. No React, no
  network, no clock. Property-tested.
- **`src/net`**: a host-authoritative protocol over
  [Trystero](https://github.com/dmotz/trystero) (WebRTC, signalled via public
  Nostr relays). The host validates every request, owns the round clock and
  sends each player only what they may see: **the spy's identity and the secret
  location never reach the wrong browser**. Identities are cryptographically
  verified; the host is pinned by the invite link.
- **`src/screens`, `src/components`**: the React UI on top of a `Session`
  object. Host and guest look the same to it.

Details and the threat model: [docs/network.md](docs/network.md).

## Develop

```bash
nvm use          # Node 22
npm ci
npm run dev      # http://localhost:5173/spyfall/
```

Two tabs of one browser share an identity; open the second one with
`/spyfall/?fresh` (or use a private window) to play against yourself.

```bash
npm test           # 280+ tests: core, network, i18n, UI
npm run lint
npm run typecheck
npm run build
npx playwright install chromium   # once
npm run e2e        # real browsers, real P2P, local relay
```

Optional `.env` (see `.env.example`): `VITE_ICE_SERVERS` adds STUN/TURN servers
for players behind strict NATs or mobile carriers, and `VITE_RELAY_URLS` points
the app at your own Nostr relay. Both are build-time settings on purpose.
