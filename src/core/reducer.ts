import { isValidPlayerId, isValidRoomCode } from "./ids";
import { nameKey, sanitizeName } from "./names";
import { DEFAULT_SETTINGS, LIMITS, SCORING, minPlayersFor } from "./rules";
import type {
  Action,
  ActionResult,
  Deal,
  GameError,
  GameEvent,
  PlayerId,
  RoomSettings,
  RoomState,
  Round,
  RoundEnd,
  RoundSummary,
  Timer,
  Vote,
} from "./types";

const fail = (error: GameError): ActionResult => ({ ok: false, error });

/** Every accepted change goes through here so `rev` stays exact. */
const commit = (
  base: RoomState,
  patch: Partial<Omit<RoomState, "rev">>,
  events: readonly GameEvent[] = []
): ActionResult => ({
  ok: true,
  state: { ...base, ...patch, rev: base.rev + 1 },
  events,
});

const unchanged = (state: RoomState): ActionResult => ({
  ok: true,
  state,
  events: [],
});

function parseSettings(
  patch: Partial<RoomSettings>,
  base: RoomSettings
): RoomSettings | null {
  const spyCount = patch.spyCount ?? base.spyCount;
  const roundMs = patch.roundMs ?? base.roundMs;
  if (spyCount !== 1 && spyCount !== 2) return null;
  if (
    !Number.isInteger(roundMs) ||
    roundMs < LIMITS.minRoundMs ||
    roundMs > LIMITS.maxRoundMs
  ) {
    return null;
  }
  return { spyCount, roundMs };
}

export interface CreateRoomInput {
  readonly code: string;
  readonly hostId: PlayerId;
  readonly hostName: string;
  readonly settings?: Partial<RoomSettings>;
}

export function createRoom(input: CreateRoomInput): ActionResult {
  if (!isValidRoomCode(input.code)) return fail("invalidRoom");
  if (!isValidPlayerId(input.hostId)) return fail("invalidPlayerId");
  const name = sanitizeName(input.hostName);
  if (name === null) return fail("invalidName");
  const settings = parseSettings(input.settings ?? {}, DEFAULT_SETTINGS);
  if (settings === null) return fail("invalidSettings");

  return {
    ok: true,
    events: [{ type: "playerJoined", playerId: input.hostId }],
    state: {
      code: input.code,
      hostId: input.hostId,
      settings,
      players: [{ id: input.hostId, name, points: 0 }],
      banned: [],
      stage: { phase: "lobby" },
      lastRound: null,
      rev: 0,
    },
  };
}

// --- timer ------------------------------------------------------------------

const pauseTimer = (timer: Timer, at: number): Timer =>
  timer.status === "running"
    ? { status: "paused", remainingMs: Math.max(0, timer.deadlineAt - at) }
    : timer;

const resumeTimer = (timer: Timer, at: number): Timer =>
  timer.status === "paused"
    ? { status: "running", deadlineAt: at + timer.remainingMs }
    : timer;

export function remainingMs(timer: Timer, now: number): number {
  return timer.status === "paused"
    ? timer.remainingMs
    : Math.max(0, timer.deadlineAt - now);
}

// --- round lifecycle helpers ------------------------------------------------

function finishRound(
  state: RoomState,
  round: Round,
  end: RoundEnd,
  awards: ReadonlyMap<PlayerId, number>,
  at: number,
  events: readonly GameEvent[] = []
): ActionResult {
  const present = new Set(state.players.map((p) => p.id));
  const deltas = [...awards]
    .filter(([id, delta]) => delta !== 0 && present.has(id))
    .map(([playerId, delta]) => ({ playerId, delta }));
  const gained = new Map(deltas.map((d) => [d.playerId, d.delta]));

  const summary: RoundSummary = {
    end,
    spyIds: round.spyIds,
    location: round.location,
    deltas,
    endedAt: at,
  };
  return commit(
    state,
    {
      players: state.players.map((p) => {
        const delta = gained.get(p.id);
        return delta ? { ...p, points: p.points + delta } : p;
      }),
      stage: { phase: "lobby" },
      lastRound: summary,
    },
    [...events, { type: "roundEnded", summary }]
  );
}

const spiesIn = (round: Round): PlayerId[] =>
  round.spyIds.filter((id) => round.participants.includes(id));

const civiliansIn = (round: Round): PlayerId[] =>
  round.participants.filter((id) => !round.spyIds.includes(id));

function resumePlaying(
  state: RoomState,
  round: Round,
  at: number,
  events: readonly GameEvent[]
): ActionResult {
  return commit(
    state,
    {
      stage: {
        phase: "playing",
        round: { ...round, timer: resumeTimer(round.timer, at) },
      },
    },
    events
  );
}

/** Closes the vote when every eligible voter has cast a ballot. */
function settleVote(
  state: RoomState,
  round: Round,
  vote: Vote,
  at: number,
  events: readonly GameEvent[]
): ActionResult {
  const voters = round.participants.filter((id) => id !== vote.accusedId);
  const everyoneVoted = voters.every((id) =>
    vote.ballots.some((b) => b.voterId === id)
  );
  if (!everyoneVoted) {
    return commit(state, { stage: { phase: "voting", round, vote } }, events);
  }

  const unanimous = vote.ballots.every((b) => b.ballot === "spy");
  if (!unanimous) {
    return resumePlaying(state, round, at, [
      ...events,
      { type: "voteFailed", vote },
    ]);
  }

  const awards = new Map<PlayerId, number>();
  const { accusedId, accuserId, ballots } = vote;
  if (round.spyIds.includes(accusedId)) {
    for (const id of civiliansIn(round)) {
      awards.set(
        id,
        id === accuserId
          ? SCORING.caughtSpy.accuser
          : SCORING.caughtSpy.otherCivilian
      );
    }
    return finishRound(
      state,
      round,
      { kind: "voteCaughtSpy", accusedId, accuserId, ballots },
      awards,
      at,
      events
    );
  }
  for (const id of spiesIn(round)) awards.set(id, SCORING.wrongAccusation.spy);
  return finishRound(
    state,
    round,
    { kind: "voteWrongPerson", accusedId, accuserId, ballots },
    awards,
    at,
    events
  );
}

// --- membership -------------------------------------------------------------

function removePlayer(
  state: RoomState,
  id: PlayerId,
  at: number,
  how: "left" | "kicked"
): ActionResult {
  const players = state.players.filter((p) => p.id !== id);
  const hostLeft = id === state.hostId;
  const hostId = hostLeft ? (players[0]?.id ?? "") : state.hostId;
  const events: GameEvent[] = [
    { type: how === "kicked" ? "playerKicked" : "playerLeft", playerId: id },
  ];
  if (hostLeft && players.length > 0) {
    events.push({ type: "hostChanged", hostId });
  }
  const base: RoomState = {
    ...state,
    players,
    hostId,
    banned: how === "kicked" ? [...state.banned, id] : state.banned,
  };

  if (players.length === 0) {
    return commit(base, { stage: { phase: "lobby" } }, [
      ...events,
      { type: "roomEmpty" },
    ]);
  }
  if (state.stage.phase === "lobby") return commit(base, {}, events);

  const { round } = state.stage;
  if (!round.participants.includes(id)) return commit(base, {}, events);

  const next: Round = {
    ...round,
    participants: round.participants.filter((p) => p !== id),
  };
  if (spiesIn(next).length === 0) {
    return finishRound(
      base,
      next,
      { kind: "cancelled", reason: "spyLeft" },
      new Map(),
      at,
      events
    );
  }
  if (next.participants.length < LIMITS.minPlayersToContinue) {
    return finishRound(
      base,
      next,
      { kind: "cancelled", reason: "notEnoughPlayers" },
      new Map(),
      at,
      events
    );
  }
  if (state.stage.phase === "playing") {
    return commit(base, { stage: { phase: "playing", round: next } }, events);
  }

  const { vote } = state.stage;
  if (id === vote.accusedId || id === vote.accuserId) {
    return resumePlaying(base, next, at, [
      ...events,
      { type: "voteCancelled" },
    ]);
  }
  return settleVote(
    base,
    next,
    { ...vote, ballots: vote.ballots.filter((b) => b.voterId !== id) },
    at,
    events
  );
}

function validateDeal(
  deal: Deal,
  participants: readonly PlayerId[],
  settings: RoomSettings
): boolean {
  const { spyIds, location, locationList } = deal;
  if (spyIds.length !== settings.spyCount) return false;
  if (new Set(spyIds).size !== spyIds.length) return false;
  if (!spyIds.every((id) => participants.includes(id))) return false;
  if (
    locationList.length < 1 ||
    locationList.length > LIMITS.maxLocationListSize
  ) {
    return false;
  }
  if (new Set(locationList.map((l) => l.id)).size !== locationList.length) {
    return false;
  }
  return locationList.some((l) => l.id === location.id);
}

// --- reducer ----------------------------------------------------------------

/**
 * Pure state machine. Peers are untrusted, so bad input yields
 * `{ ok: false, error }`; it never throws and never mutates its arguments.
 */
export function applyAction(state: RoomState, action: Action): ActionResult {
  const { by, at } = action;

  if (action.type === "join") {
    if (!isValidPlayerId(by)) return fail("invalidPlayerId");
    if (state.banned.includes(by)) return fail("banned");
    if (state.players.some((p) => p.id === by)) return unchanged(state);
    const name = sanitizeName(action.name);
    if (name === null) return fail("invalidName");
    if (state.players.length >= LIMITS.maxPlayers) return fail("roomFull");
    const key = nameKey(name);
    if (state.players.some((p) => nameKey(p.name) === key)) {
      return fail("nameTaken");
    }
    return commit(
      state,
      {
        players: [...state.players, { id: by, name, points: 0 }],
        // The first player into an empty room becomes its host.
        hostId: state.players.length === 0 ? by : state.hostId,
      },
      [{ type: "playerJoined", playerId: by }]
    );
  }

  if (!state.players.some((p) => p.id === by)) return fail("notAPlayer");

  switch (action.type) {
    case "leave":
      return removePlayer(state, by, at, "left");

    case "kick": {
      if (by !== state.hostId) return fail("notHost");
      const { target } = action;
      if (target === by || !state.players.some((p) => p.id === target)) {
        return fail("invalidTarget");
      }
      return removePlayer(state, target, at, "kicked");
    }

    case "updateSettings": {
      if (by !== state.hostId) return fail("notHost");
      if (state.stage.phase !== "lobby") return fail("wrongPhase");
      const settings = parseSettings(action.settings, state.settings);
      return settings === null
        ? fail("invalidSettings")
        : commit(state, { settings });
    }

    case "startRound": {
      if (by !== state.hostId) return fail("notHost");
      if (state.stage.phase !== "lobby") return fail("wrongPhase");
      const participants = state.players.map((p) => p.id);
      if (participants.length < minPlayersFor(state.settings)) {
        return fail("notEnoughPlayers");
      }
      const { deal } = action;
      if (!validateDeal(deal, participants, state.settings)) {
        return fail("invalidDeal");
      }
      const round: Round = {
        participants,
        spyIds: [...deal.spyIds],
        location:
          deal.locationList.find((l) => l.id === deal.location.id) ??
          deal.location,
        locationList: deal.locationList.map(({ id, title }) => ({ id, title })),
        startedAt: at,
        timer: { status: "running", deadlineAt: at + state.settings.roundMs },
      };
      return commit(
        state,
        { stage: { phase: "playing", round }, lastRound: null },
        [{ type: "roundStarted" }]
      );
    }

    case "accuse": {
      if (state.stage.phase !== "playing") return fail("wrongPhase");
      const { round } = state.stage;
      if (!round.participants.includes(by)) return fail("notParticipant");
      const { accusedId } = action;
      if (accusedId === by || !round.participants.includes(accusedId)) {
        return fail("invalidTarget");
      }
      if (round.timer.status === "running" && at >= round.timer.deadlineAt) {
        return fail("timeExpired");
      }
      const vote: Vote = {
        accusedId,
        accuserId: by,
        ballots: [],
        deadlineAt: at + LIMITS.voteMs,
      };
      return commit(
        state,
        {
          stage: {
            phase: "voting",
            round: { ...round, timer: pauseTimer(round.timer, at) },
            vote,
          },
        },
        [{ type: "voteStarted", vote }]
      );
    }

    case "castVote": {
      if (state.stage.phase !== "voting") return fail("wrongPhase");
      const { round, vote } = state.stage;
      if (!round.participants.includes(by)) return fail("notParticipant");
      if (by === vote.accusedId) return fail("accusedCannotVote");
      if (vote.ballots.some((b) => b.voterId === by)) {
        return fail("alreadyVoted");
      }
      return settleVote(
        state,
        round,
        {
          ...vote,
          ballots: [...vote.ballots, { voterId: by, ballot: action.ballot }],
        },
        at,
        []
      );
    }

    case "guessLocation": {
      if (state.stage.phase !== "playing") return fail("wrongPhase");
      const { round } = state.stage;
      if (!spiesIn(round).includes(by)) return fail("notSpy");
      const { locationId } = action;
      if (!round.locationList.some((l) => l.id === locationId)) {
        return fail("unknownLocation");
      }
      if (round.timer.status === "running" && at >= round.timer.deadlineAt) {
        return fail("timeExpired");
      }
      const awards = new Map<PlayerId, number>();
      if (locationId === round.location.id) {
        awards.set(by, SCORING.guessRight.spy);
        return finishRound(
          state,
          round,
          { kind: "spyGuessedRight", spyId: by, locationId },
          awards,
          at
        );
      }
      for (const id of civiliansIn(round)) {
        awards.set(id, SCORING.guessWrong.civilian);
      }
      return finishRound(
        state,
        round,
        { kind: "spyGuessedWrong", spyId: by, locationId },
        awards,
        at
      );
    }

    case "timeUp": {
      if (by !== state.hostId) return fail("notHost");
      if (state.stage.phase !== "playing") return fail("wrongPhase");
      const { round } = state.stage;
      if (round.timer.status !== "running" || at < round.timer.deadlineAt) {
        return fail("timeNotExpired");
      }
      const awards = new Map<PlayerId, number>();
      for (const id of spiesIn(round)) awards.set(id, SCORING.spyTimeUp);
      return finishRound(state, round, { kind: "timeUp" }, awards, at);
    }

    case "closeVote": {
      if (by !== state.hostId) return fail("notHost");
      if (state.stage.phase !== "voting") return fail("wrongPhase");
      const { round, vote } = state.stage;
      if (at < vote.deadlineAt) return fail("timeNotExpired");
      // Voters who stayed silent count as "not a spy": the vote cannot succeed.
      return resumePlaying(state, round, at, [{ type: "voteFailed", vote }]);
    }

    case "abortRound": {
      if (by !== state.hostId) return fail("notHost");
      if (state.stage.phase === "lobby") return fail("wrongPhase");
      return finishRound(
        state,
        state.stage.round,
        { kind: "cancelled", reason: "hostAborted" },
        new Map(),
        at
      );
    }
  }
}
