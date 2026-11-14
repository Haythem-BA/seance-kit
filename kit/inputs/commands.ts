import { isVoteId, MAX_VOTE_ID } from "./events.ts";
import type { Parsed } from "./events.ts";

export type SignalCommand = { k: "signal" };
export type VoteOpenCommand = { k: "vote-open"; id: number; ch: string[] };
export type VoteCloseCommand = { k: "vote-close"; id: number };
export type ScreenCommand = SignalCommand | VoteOpenCommand | VoteCloseCommand;

export const MAX_CHOICES = 8;
export const MAX_CHOICE_LENGTH = 40; // UTF-16 code units

export function isChoice(s: unknown): s is string {
  return typeof s === "string" && s.length >= 1 && s.length <= MAX_CHOICE_LENGTH;
}

function checkId(id: number): void {
  if (!isVoteId(id)) throw new RangeError(`vote id must be a whole number from 0 to ${MAX_VOTE_ID}`);
}

export function signalCommand(): SignalCommand {
  return { k: "signal" };
}

/** Copies `choices`. Throws a RangeError for a bad id, 0 or more than 8 Choices, or a bad label. */
export function voteOpenCommand(id: number, choices: readonly string[]): VoteOpenCommand {
  checkId(id);
  if (choices.length < 1 || choices.length > MAX_CHOICES) {
    throw new RangeError(`a vote needs 1 to ${MAX_CHOICES} Choices`);
  }
  if (!choices.every(isChoice)) {
    throw new RangeError(`each Choice must have 1 to ${MAX_CHOICE_LENGTH} UTF-16 code units`);
  }
  // `+ 0` turns -0 into 0, as JSON does.
  return { k: "vote-open", id: id + 0, ch: [...choices] };
}

/** Throws a RangeError for a bad id. */
export function voteCloseCommand(id: number): VoteCloseCommand {
  checkId(id);
  return { k: "vote-close", id: id + 0 };
}

function hasExactKeys(p: object, keys: readonly string[]): boolean {
  const own = Object.keys(p);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(p, key));
}

/** Never throws. */
export function parseCommand(p: unknown): Parsed<ScreenCommand> {
  if (typeof p !== "object" || p === null || Array.isArray(p)) {
    return { ok: false, why: "not an object" };
  }
  const rec = p as Record<string, unknown>;
  const k = Object.hasOwn(p, "k") ? rec["k"] : undefined;
  if (k === "signal") {
    if (!hasExactKeys(p, ["k"])) return { ok: false, why: "wrong fields" };
    return { ok: true, value: signalCommand() };
  }
  if (k === "vote-close") {
    if (!hasExactKeys(p, ["k", "id"])) return { ok: false, why: "wrong fields" };
    const id = rec["id"];
    if (!isVoteId(id)) return { ok: false, why: "bad id" };
    return { ok: true, value: voteCloseCommand(id) };
  }
  if (k === "vote-open") {
    if (!hasExactKeys(p, ["k", "id", "ch"])) return { ok: false, why: "wrong fields" };
    const id = rec["id"];
    const ch = rec["ch"];
    if (!isVoteId(id)) return { ok: false, why: "bad id" };
    if (!Array.isArray(ch) || ch.length < 1 || ch.length > MAX_CHOICES) {
      return { ok: false, why: "bad ch" };
    }
    const labels: unknown[] = [...ch];
    if (!labels.every(isChoice)) return { ok: false, why: "bad ch" };
    return { ok: true, value: voteOpenCommand(id, labels as string[]) };
  }
  return { ok: false, why: "unknown k" };
}
