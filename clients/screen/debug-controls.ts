import { voteCloseCommand, voteOpenCommand } from "../../kit/inputs/commands.ts";
import type { VoteCloseCommand, VoteOpenCommand } from "../../kit/inputs/commands.ts";
import type { InputEvent } from "../../kit/inputs/events.ts";
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";

export type DebugVoteState = { nextId: number; lastSentId: number | null };

export const INITIAL_DEBUG_VOTE_STATE: DebugVoteState = { nextId: 1, lastSentId: null };

/** Requirements 11.4, 11.5. Null when no Player is connected; the state is then unchanged. */
export function openTestVote(
  players: readonly PlayerEntry[],
  s: DebugVoteState,
): { cmd: VoteOpenCommand; next: DebugVoteState } | null {
  const names = players
    .filter((p) => p.st === "connected")
    .sort((a, b) => a.slot - b.slot)
    .map((p) => p.name);
  if (names.length === 0) return null;
  return {
    cmd: voteOpenCommand(s.nextId, names),
    next: { nextId: s.nextId + 1, lastSentId: s.nextId },
  };
}

/** Requirements 11.6, 11.9. */
export function closeVote(s: DebugVoteState): VoteCloseCommand | null {
  return s.lastSentId === null ? null : voteCloseCommand(s.lastSentId);
}

export type EventLogEntry = { name: string; ev: InputEvent };
export const EVENT_LOG_SIZE = 10;

/** Newest first, at most 10 (Requirement 11.7). */
export function addLogEntry(log: readonly EventLogEntry[], e: EventLogEntry): EventLogEntry[] {
  return [e, ...log].slice(0, EVENT_LOG_SIZE);
}

export function logText(e: EventLogEntry): string {
  const { ev } = e;
  if (ev.k === "vote") return `${e.name}: vote ${ev.id} → ${ev.c}`;
  return `${e.name}: ${ev.k}`;
}
