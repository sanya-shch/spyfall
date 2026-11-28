import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "../core";

const INVITE_ID_RE = new RegExp(
  `^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}~[A-Za-z0-9_-]{8,64}$`
);

export const isInviteId = (value: string): boolean => INVITE_ID_RE.test(value);

/**
 * Link that carries the full room id. The part after `~` is the host's
 * verified key, which is what lets a guest know it is talking to the real host.
 */
export function buildInviteUrl(
  roomId: string,
  location: Pick<Location, "origin" | "pathname"> = window.location
): string {
  return `${location.origin}${location.pathname}#/join/${encodeURIComponent(roomId)}`;
}

/** Accepts a pasted invite link or a bare room id. Returns `null` if neither. */
export function parseInvite(input: string): string | null {
  const text = input.trim();
  const marker = "#/join/";
  const raw = text.includes(marker)
    ? text.slice(text.indexOf(marker) + marker.length)
    : text;
  let id: string;
  try {
    id = decodeURIComponent(raw.split(/[?\s]/)[0] ?? "");
  } catch {
    return null;
  }
  return isInviteId(id) ? id : null;
}
