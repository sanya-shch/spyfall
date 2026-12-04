import {
  createCryptoRng,
  generateRoomCode,
  rebaseTime,
  sanitizeName,
} from "../core";
import {
  type GuestSession,
  type Session,
  type TrysteroOptions,
  createGuestSession,
  createHostSession,
  createTrysteroGuestTransport,
  createTrysteroHostTransport,
  systemClock,
} from "../net";
import locations from "../constants/locations";
import { isInviteId } from "./invite";
import { type SavedSession, saveGuest, saveHost } from "./saved-session";

export interface ActiveSession {
  readonly session: Session;
  readonly kind: "host" | "guest";
  readonly roomId: string;
  // Present for guests: lets the UI retry with another name.
  readonly guest?: GuestSession;
}

export class StartError extends Error {
  constructor(
    readonly reason: "invalidName" | "invalidInvite" | "network",
    cause?: unknown
  ) {
    super(reason, { cause });
  }
}

/**
 * Optional runtime knobs, all safe to leave unset:
 * - `?fresh` in the page URL gives this tab a throwaway identity, so two tabs
 *   of one browser can play against each other during development;
 * - `VITE_ICE_SERVERS` is a JSON array of WebRTC ICE servers (STUN/TURN);
 * - `VITE_RELAY_URLS` is a JSON array of Nostr relay URLs, e.g. your own relay,
 *   or the local one used by the end-to-end tests.
 * Both are build-time settings on purpose: a link must never be able to point
 * the app at someone else's infrastructure.
 */
export function trysteroOptions(
  search: string = window.location.search,
  env: { VITE_ICE_SERVERS?: string; VITE_RELAY_URLS?: string } = import.meta.env
): TrysteroOptions {
  const readList = (raw: string | undefined): unknown[] | undefined => {
    try {
      const parsed: unknown = JSON.parse(raw ?? "null");
      return Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return undefined; // a malformed value falls back to the defaults
    }
  };
  const iceServers = readList(env.VITE_ICE_SERVERS) as
    RTCIceServer[] | undefined;
  const relays = readList(env.VITE_RELAY_URLS)?.filter(
    (url): url is string => typeof url === "string" && /^wss?:\/\//.test(url)
  );

  return {
    ...(new URLSearchParams(search).has("fresh")
      ? { identity: "none" as const }
      : {}),
    ...(iceServers ? { rtcConfig: { iceServers } } : {}),
    ...(relays?.length ? { relayUrls: relays } : {}),
  };
}

const pool = locations.map(({ id, title }: { id: string; title: string }) => ({
  id,
  title,
}));

export async function hostRoom(rawName: string): Promise<ActiveSession> {
  const name = sanitizeName(rawName);
  if (name === null) throw new StartError("invalidName");
  try {
    const rng = createCryptoRng();
    const code = generateRoomCode(rng);
    const transport = await createTrysteroHostTransport(
      code,
      trysteroOptions()
    );
    const session = await createHostSession({
      transport,
      clock: systemClock,
      rng,
      pool,
      code,
      hostName: name,
      onStateChange: (state) => saveHost(state),
    });
    return { session, kind: "host", roomId: session.roomId };
  } catch (cause) {
    throw new StartError("network", cause);
  }
}

export async function joinRoom(
  roomId: string,
  rawName: string
): Promise<ActiveSession> {
  if (!isInviteId(roomId)) throw new StartError("invalidInvite");
  const name = sanitizeName(rawName);
  if (name === null) throw new StartError("invalidName");
  try {
    const transport = await createTrysteroGuestTransport(
      roomId,
      trysteroOptions()
    );
    const guest = await createGuestSession({
      transport,
      clock: systemClock,
      name,
    });
    // Remember the seat right away: if the host is slow to answer, a reload
    // ("Try again") can rejoin instead of starting from scratch.
    saveGuest(roomId, name);
    return { session: guest, kind: "guest", roomId, guest };
  } catch (cause) {
    throw new StartError("network", cause);
  }
}

/**
 * Picks a saved game back up after a reload or a closed tab. A host continues
 * the very same room (same code, same verified identity, so the invite link
 * still works and guests reconnect on their own); a guest simply joins again.
 */
export async function resumeSession(
  saved: SavedSession,
  now = Date.now()
): Promise<ActiveSession> {
  if (saved.kind === "guest") return joinRoom(saved.roomId, saved.name);

  try {
    const rng = createCryptoRng();
    const { state } = saved;
    const transport = await createTrysteroHostTransport(
      state.code,
      trysteroOptions()
    );
    const session = await createHostSession({
      transport,
      clock: systemClock,
      rng,
      pool,
      code: state.code,
      hostName: state.players.find((p) => p.id === state.hostId)?.name ?? "",
      initialState: rebaseTime(state, saved.savedAt, now),
      onStateChange: (next) => saveHost(next),
    });
    return { session, kind: "host", roomId: session.roomId };
  } catch (cause) {
    throw new StartError("network", cause);
  }
}
