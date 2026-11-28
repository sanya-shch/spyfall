import { createCryptoRng, generateRoomCode, sanitizeName } from "../core";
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

export interface ActiveSession {
  readonly session: Session;
  readonly kind: "host" | "guest";
  readonly roomId: string;
  /** Present for guests: lets the UI retry with another name. */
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
 * - `VITE_ICE_SERVERS` is a JSON array of WebRTC ICE servers (STUN/TURN).
 */
export function trysteroOptions(
  search: string = window.location.search,
  env: { VITE_ICE_SERVERS?: string } = import.meta.env
): TrysteroOptions {
  let iceServers: RTCIceServer[] | undefined;
  try {
    const parsed: unknown = JSON.parse(env.VITE_ICE_SERVERS ?? "null");
    if (Array.isArray(parsed)) iceServers = parsed as RTCIceServer[];
  } catch {
    /* ignore a malformed value: fall back to the defaults */
  }
  return {
    ...(new URLSearchParams(search).has("fresh")
      ? { identity: "none" as const }
      : {}),
    ...(iceServers ? { rtcConfig: { iceServers } } : {}),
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
    return { session: guest, kind: "guest", roomId, guest };
  } catch (cause) {
    throw new StartError("network", cause);
  }
}
