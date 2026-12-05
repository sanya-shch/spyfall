# Game rules and state machine

`src/core` is a pure TypeScript implementation of the game. It has no React,
no network and no clock: the host stamps every action with a time, randomness
is injected, and every result is plain JSON.

## Rules (unchanged from v1)

- 3+ players; 5+ with two spies. At most 12 per room.
- One round: the dealer picks the spy (or two) and a secret location from a
  list of 30. Civilians know the location, spies do not.
- Clock: 10 minutes by default, paused while a vote is open. The host can set
  it from 1 to 15 minutes in the lobby, one minute per step.
- Anyone may accuse another player. Everyone except the accused votes.
  The vote only succeeds if it is **unanimous**; otherwise the clock resumes.
  A vote open for 60 seconds fails on its own (silent voters count as "not a
  spy"), so nobody can stall the game.
- A spy may guess the location at any time during play.

| Outcome                              | Points                              |
| ------------------------------------ | ----------------------------------- |
| Time runs out                        | each spy +2                         |
| Unanimous vote catches a spy         | accuser +2, every other civilian +1 |
| Unanimous vote accuses a civilian    | each spy +4                         |
| Spy guesses the location             | that spy +4                         |
| Spy guesses wrong                    | each civilian +1                    |
| Round cancelled (host, spy left, <3) | nobody                              |

## Deliberate changes from v1

- With two spies a wrong guess no longer hands the _other spy_ a point, and a
  spy who accuses (and catches) their partner gets no accuser bonus.
- A stalled vote closes after 60 s instead of freezing the round clock forever.
- Time-up, vote results and guesses are resolved once, by the host, instead of
  by whichever client happened to notice first.
- Players who join mid-round wait for the next round and cannot vote.
- If the spy leaves, or fewer than three participants remain, the round is
  cancelled instead of hanging forever. A host who leaves hands the room over.
- Names are sanitised (control, bidi and zero-width characters stripped),
  unique per room, and capped at 15 characters.
- Room codes use an alphabet without `0/O/1/I`.

## State machine

```mermaid
stateDiagram-v2
    [*] --> lobby
    lobby --> playing: startRound (host, enough players)
    playing --> voting: accuse (clock pauses)
    voting --> playing: vote not unanimous, vote timed out (closeVote), accuser or accused left (clock resumes)
    voting --> lobby: unanimous vote scores the round
    playing --> lobby: timeUp / spy guesses / abortRound / round cancelled
    voting --> lobby: abortRound / round cancelled
```

## Design notes

- **One reducer, no I/O.** `applyAction(state, action)` returns
  `{ ok: true, state, events }` or `{ ok: false, error }`. Input comes from
  untrusted peers, so invalid actions are values, never exceptions, and the
  input state is never mutated (tests deep-freeze it).
- **Identity comes from the transport.** `action.by` is set by whoever
  authenticates the connection; payload-supplied identities are never read.
- **Secrets never leave the host.** `RoomState` contains the spies.
  `projectFor(state, viewer)` is the only thing sent to a peer: civilians get
  the location, spies and spectators get `null`, and the spies are revealed
  only in `lastRound` after the round ends.
- **Randomness is dealt once.** `createDeal` (Fisher–Yates over an unbiased
  `crypto` RNG with rejection sampling) runs on the host and its result is
  carried by the `startRound` action, which keeps the reducer deterministic.
- **Time is data.** The timer is `running { deadlineAt }` or
  `paused { remainingMs }`; `remainingMs(timer, now)` derives the display.
- **No prototype pollution.** Player ids are validated against a narrow
  base64url pattern with a prototype-key denylist, and per-player collections
  are arrays of entries, not objects.

## Testing

Unit tests cover every action and error path. A property-based test
(`fast-check`) plays up to 150 random actions per run and checks structural
invariants after each one: unique ids and names, host is a member, participants
are players, spies are participants, the clock matches the phase, a full ballot
box is always resolved, points of remaining players never drop, `rev` moves by
exactly one, and the state survives a JSON round trip. The test fails if the
generator stops reaching voting, scoring or cancelled rounds.
