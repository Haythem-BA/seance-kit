// Game messages from the screen to the phones: `left` (seconds left) and `paint` (the Picture).
// Pure functions only. This file imports nothing.

export type LeftMessage = { k: "left"; s: number };
export type PaintMessage = { k: "paint"; pic: number };
export type GameMessage = LeftMessage | PaintMessage;

export function leftMessage(s: number): LeftMessage {
  return { k: "left", s: s + 0 };
}

export function paintMessage(pic: number): PaintMessage {
  return { k: "paint", pic: pic + 0 };
}

function hasExactKeys(p: object, keys: readonly string[]): boolean {
  const own = Object.keys(p);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(p, key));
}

/**
 * Parses a `left` or `paint` message. Keys must match exactly. `s` must be a whole number 0 to 10,
 * `pic` a whole number 0 to 6. Returns null for anything else. Never throws.
 */
export function parseGameMessage(p: unknown): GameMessage | null {
  if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
  const rec = p as Record<string, unknown>;
  const k = Object.hasOwn(p, "k") ? rec["k"] : undefined;
  if (k === "left") {
    if (!hasExactKeys(p, ["k", "s"])) return null;
    const s = rec["s"];
    if (!Number.isInteger(s) || (s as number) < 0 || (s as number) > 10) return null;
    return leftMessage(s as number);
  }
  if (k === "paint") {
    if (!hasExactKeys(p, ["k", "pic"])) return null;
    const pic = rec["pic"];
    if (!Number.isInteger(pic) || (pic as number) < 0 || (pic as number) > 6) return null;
    return paintMessage(pic as number);
  }
  return null;
}
