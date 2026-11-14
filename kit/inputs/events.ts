export type TapEvent = { k: "tap" };
export type ShakeEvent = { k: "shake" };
export type VoteEvent = { k: "vote"; id: number; c: number };
export type InputEvent = TapEvent | ShakeEvent | VoteEvent;

export const MAX_VOTE_ID = Number.MAX_SAFE_INTEGER; // 2^53 - 1
export const MAX_CHOICE_INDEX = 7;

export type Parsed<T> = { ok: true; value: T } | { ok: false; why: string };

export function isVoteId(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

export function isChoiceIndex(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MAX_CHOICE_INDEX;
}

export function tapEvent(): TapEvent {
  return { k: "tap" };
}

export function shakeEvent(): ShakeEvent {
  return { k: "shake" };
}

/** Throws a RangeError for a bad id or c. */
export function voteEvent(id: number, c: number): VoteEvent {
  if (!isVoteId(id)) throw new RangeError(`vote id must be a whole number from 0 to ${MAX_VOTE_ID}`);
  if (!isChoiceIndex(c)) {
    throw new RangeError(`choice index must be a whole number from 0 to ${MAX_CHOICE_INDEX}`);
  }
  // `+ 0` turns -0 into 0, as JSON does.
  return { k: "vote", id: id + 0, c: c + 0 };
}

function hasExactKeys(p: object, keys: readonly string[]): boolean {
  const own = Object.keys(p);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(p, key));
}

/** Never throws. */
export function parseEvent(p: unknown): Parsed<InputEvent> {
  if (typeof p !== "object" || p === null || Array.isArray(p)) {
    return { ok: false, why: "not an object" };
  }
  const k = Object.hasOwn(p, "k") ? (p as Record<string, unknown>)["k"] : undefined;
  if (k === "tap" || k === "shake") {
    if (!hasExactKeys(p, ["k"])) return { ok: false, why: "wrong fields" };
    return { ok: true, value: k === "tap" ? tapEvent() : shakeEvent() };
  }
  if (k === "vote") {
    if (!hasExactKeys(p, ["k", "id", "c"])) return { ok: false, why: "wrong fields" };
    const { id, c } = p as Record<string, unknown>;
    if (!isVoteId(id)) return { ok: false, why: "bad id" };
    if (!isChoiceIndex(c)) return { ok: false, why: "bad c" };
    return { ok: true, value: voteEvent(id, c) };
  }
  return { ok: false, why: "unknown k" };
}
