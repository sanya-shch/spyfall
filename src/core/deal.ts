import { LIMITS } from "./rules";
import { type Rng, sample, shuffle } from "./rng";
import type { Deal, LocationRef, PlayerId } from "./types";

export interface DealInput {
  readonly playerIds: readonly PlayerId[];
  readonly spyCount: number;
  readonly pool: readonly LocationRef[];
  readonly rng: Rng;
  readonly listSize?: number;
}

/**
 * Picks spies and the secret location. Randomness lives here, outside the
 * reducer, so the host can deal once and every later step stays reproducible.
 * Spies are distinct by construction (a partial shuffle, never a re-roll loop).
 */
export function createDeal(input: DealInput): Deal {
  const { playerIds, spyCount, pool, rng } = input;
  const listSize = Math.min(
    input.listSize ?? LIMITS.locationListSize,
    LIMITS.maxLocationListSize,
    pool.length
  );

  if (spyCount < 1 || spyCount > playerIds.length) {
    throw new RangeError("spyCount must be between 1 and the player count");
  }
  if (listSize < 1) throw new RangeError("location pool is empty");

  const spyIds = shuffle(playerIds, rng).slice(0, spyCount);
  const locationList = sample(pool, listSize, rng).map(({ id, title }) => ({
    id,
    title,
  }));
  const location = locationList[rng.int(locationList.length)] as LocationRef;

  return { spyIds, location, locationList };
}
