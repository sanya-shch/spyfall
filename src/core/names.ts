import { LIMITS } from "./rules";

const INVISIBLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/gu;

/**
 * Normalises a display name or returns `null` when it is unusable.
 * Strips control, bidi-override and zero-width characters (spoofing, layout
 * attacks), collapses whitespace and counts code points, not UTF-16 units.
 */
export function sanitizeName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .normalize("NFC")
    .replace(/\s+/gu, " ")
    .replace(INVISIBLE, "")
    .trim();
  const length = Array.from(cleaned).length;
  if (length < 1 || length > LIMITS.nameMaxLength) return null;
  return cleaned;
}

/** Case- and compatibility-insensitive key for "is this name taken?". */
export const nameKey = (name: string): string =>
  name.normalize("NFKC").toLowerCase();
