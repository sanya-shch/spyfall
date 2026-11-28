import { applyAction, createRoom } from "./reducer";
import type {
  Action,
  ActionResult,
  Deal,
  LocationRef,
  PlayerId,
  RoomSettings,
  RoomState,
} from "./types";

/** Shared fixtures for core tests. Not part of the public API. */
export const T0 = 1_000_000;
export const pid = (n: number): PlayerId => `player-${n}`;
export const LOCS: readonly LocationRef[] = Array.from(
  { length: 40 },
  (_, i) => ({ id: `loc-${i}`, title: `Location ${i}` })
);

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export function expectOk(result: ActionResult) {
  if (!result.ok) throw new Error(`expected ok, got error "${result.error}"`);
  return result;
}

export function expectError(result: ActionResult) {
  if (result.ok) throw new Error("expected an error, got ok");
  return result.error;
}

/** Applies actions in order and requires every one to be accepted. */
export function run(state: RoomState, ...actions: Action[]): RoomState {
  let current = deepFreeze(state);
  for (const action of actions) {
    current = deepFreeze(expectOk(applyAction(current, action)).state);
  }
  return current;
}

/** Room with players `player-0` (host) … `player-(n-1)` in the lobby. */
export function lobbyOf(
  count: number,
  settings?: Partial<RoomSettings>
): RoomState {
  const room = expectOk(
    createRoom({
      code: "ABCDEF",
      hostId: pid(0),
      hostName: "Host",
      ...(settings ? { settings } : {}),
    })
  ).state;
  const joins: Action[] = [];
  for (let i = 1; i < count; i++) {
    joins.push({ type: "join", by: pid(i), at: T0, name: `Player ${i}` });
  }
  return run(room, ...joins);
}

export function dealOf(spies: readonly PlayerId[], locationId = "loc-0"): Deal {
  const locationList = LOCS.slice(0, 6);
  return {
    spyIds: spies,
    location: locationList.find((l) => l.id === locationId) as LocationRef,
    locationList,
  };
}

/** Lobby of `count` players with a round already running at `T0`. */
export function playingOf(
  count: number,
  spies: readonly PlayerId[] = [pid(1)],
  settings?: Partial<RoomSettings>
): RoomState {
  return run(lobbyOf(count, settings), {
    type: "startRound",
    by: pid(0),
    at: T0,
    deal: dealOf(spies),
  });
}
