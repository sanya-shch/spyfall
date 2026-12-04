import { z } from "zod";

import { LIMITS, type RoomState, checkRoomInvariants } from "../core";

const id = z.string().min(1).max(64);
const text = (max: number) => z.string().min(1).max(max);
const time = z.number().finite();

const Location = z.strictObject({ id: text(64), title: text(80) });

const Timer = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("running"), deadlineAt: time }),
  z.strictObject({ status: z.literal("paused"), remainingMs: time.min(0) }),
]);

const Ballots = z
  .array(z.strictObject({ voterId: id, ballot: z.enum(["spy", "not_spy"]) }))
  .max(LIMITS.maxPlayers);

const Round = z.strictObject({
  participants: z.array(id).max(LIMITS.maxPlayers),
  spyIds: z.array(id).min(1).max(2),
  location: Location,
  locationList: z.array(Location).min(1).max(LIMITS.maxLocationListSize),
  startedAt: time,
  timer: Timer,
});

const Vote = z.strictObject({
  accusedId: id,
  accuserId: id,
  ballots: Ballots,
  deadlineAt: time,
});

const Stage = z.discriminatedUnion("phase", [
  z.strictObject({ phase: z.literal("lobby") }),
  z.strictObject({ phase: z.literal("playing"), round: Round }),
  z.strictObject({ phase: z.literal("voting"), round: Round, vote: Vote }),
]);

const RoundEnd = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("timeUp") }),
  z.strictObject({
    kind: z.literal("voteCaughtSpy"),
    accusedId: id,
    accuserId: id,
    ballots: Ballots,
  }),
  z.strictObject({
    kind: z.literal("voteWrongPerson"),
    accusedId: id,
    accuserId: id,
    ballots: Ballots,
  }),
  z.strictObject({
    kind: z.literal("spyGuessedRight"),
    spyId: id,
    locationId: text(64),
  }),
  z.strictObject({
    kind: z.literal("spyGuessedWrong"),
    spyId: id,
    locationId: text(64),
  }),
  z.strictObject({
    kind: z.literal("cancelled"),
    reason: z.enum(["hostAborted", "spyLeft", "notEnoughPlayers"]),
  }),
]);

const RoundSummary = z.strictObject({
  end: RoundEnd,
  spyIds: z.array(id).min(1).max(2),
  location: Location,
  deltas: z
    .array(z.strictObject({ playerId: id, delta: z.number().int() }))
    .max(LIMITS.maxPlayers),
  endedAt: time,
});

export const RoomStateSchema = z.strictObject({
  code: z.string().regex(/^[A-Z2-9]{6}$/),
  hostId: id,
  settings: z.strictObject({
    spyCount: z.union([z.literal(1), z.literal(2)]),
    roundMs: z.number().int().min(LIMITS.minRoundMs).max(LIMITS.maxRoundMs),
  }),
  players: z
    .array(
      z.strictObject({
        id,
        name: text(64),
        points: z.number().int().min(0).max(1_000_000),
      })
    )
    .min(1)
    .max(LIMITS.maxPlayers),
  banned: z.array(id).max(200),
  stage: Stage,
  lastRound: RoundSummary.nullable(),
  rev: z.number().int().min(0),
});

/**
 * Turns untrusted data (e.g. from localStorage, which can be stale, from an
 * older version, or edited by hand) into a `RoomState`, or `null`. Besides the
 * shape it checks the game's own invariants, so a restored room is one the
 * reducer could really have produced.
 */
export function parseRoomState(value: unknown): RoomState | null {
  const parsed = RoomStateSchema.safeParse(value);
  if (!parsed.success) return null;
  const state: RoomState = parsed.data;
  return checkRoomInvariants(state) === null ? state : null;
}
