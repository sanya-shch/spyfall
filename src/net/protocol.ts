import { z } from "zod";

import { GAME_ERRORS, LIMITS, type GameEvent, type RoomView } from "../core";

/** Bump when the wire format changes incompatibly. */
export const PROTOCOL_VERSION = 1;

const v = z.literal(PROTOCOL_VERSION);
const id = z.string().min(1).max(64);

// --- guest -> host ------------------------------------------------------------

/** What a player may ask for. The host adds identity, time and the deal. */
export const IntentSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("leave") }),
  z.strictObject({ type: z.literal("kick"), target: id }),
  z.strictObject({
    type: z.literal("updateSettings"),
    settings: z.strictObject({
      spyCount: z.union([z.literal(1), z.literal(2)]).optional(),
      roundMs: z.number().int().optional(),
    }),
  }),
  z.strictObject({ type: z.literal("startRound") }),
  z.strictObject({ type: z.literal("accuse"), accusedId: id }),
  z.strictObject({
    type: z.literal("castVote"),
    ballot: z.enum(["spy", "not_spy"]),
  }),
  z.strictObject({ type: z.literal("guessLocation"), locationId: id }),
  z.strictObject({ type: z.literal("abortRound") }),
]);
export type Intent = z.infer<typeof IntentSchema>;

export const GuestMessageSchema = z.discriminatedUnion("t", [
  z.strictObject({ v, t: z.literal("join"), name: z.string().max(64) }),
  z.strictObject({ v, t: z.literal("intent"), intent: IntentSchema }),
  z.strictObject({ v, t: z.literal("ping"), n: z.number().int().min(0) }),
]);
export type GuestMessage = z.infer<typeof GuestMessageSchema>;

// --- host -> guest ------------------------------------------------------------

const PHASES = new Set(["lobby", "playing", "voting"]);
const EVENT_TYPES = new Set([
  "playerJoined",
  "playerLeft",
  "playerKicked",
  "hostChanged",
  "roomEmpty",
  "roundStarted",
  "voteStarted",
  "voteFailed",
  "voteCancelled",
  "roundEnded",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Light structural guard. The sender is the verified host, so this protects
 * against version skew and bugs rather than against an attacker.
 */
const isRoomView = (value: unknown): value is RoomView =>
  isRecord(value) &&
  typeof value.you === "string" &&
  typeof value.rev === "number" &&
  typeof value.code === "string" &&
  typeof value.phase === "string" &&
  PHASES.has(value.phase) &&
  Array.isArray(value.players);

const isGameEvent = (value: unknown): value is GameEvent =>
  isRecord(value) &&
  typeof value.type === "string" &&
  EVENT_TYPES.has(value.type);

export const HostMessageSchema = z.discriminatedUnion("t", [
  z.strictObject({
    v,
    t: z.literal("state"),
    /** Orders messages from one host session; presence-only updates keep `rev`. */
    seq: z.number().int().min(0),
    hostNow: z.number(),
    online: z.array(id).max(LIMITS.maxPlayers),
    view: z.custom<RoomView>(isRoomView),
    events: z.array(z.custom<GameEvent>(isGameEvent)).max(8),
  }),
  z.strictObject({
    v,
    t: z.literal("rejected"),
    error: z.enum(GAME_ERRORS),
  }),
  z.strictObject({
    v,
    t: z.literal("pong"),
    n: z.number().int().min(0),
    hostNow: z.number(),
  }),
  z.strictObject({ v, t: z.literal("kicked") }),
  z.strictObject({ v, t: z.literal("left") }),
  z.strictObject({ v, t: z.literal("closed") }),
]);
export type HostMessage = z.infer<typeof HostMessageSchema>;
