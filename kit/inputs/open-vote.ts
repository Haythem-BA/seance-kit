import type { VoteCloseCommand, VoteOpenCommand } from "./commands.ts";

export type OpenVote = { readonly id: number; readonly ch: readonly string[] };
export type VoteState = { readonly open: OpenVote | null; readonly marked: number | null };
export type VoteStep = VoteOpenCommand | VoteCloseCommand | { k: "joined" };

export const NO_VOTE: VoteState = { open: null, marked: null };

/** Same Vote_Id and identical Choices (same strings, same order). */
export function isSameVote(open: OpenVote, cmd: VoteOpenCommand): boolean {
  return open.id === cmd.id && open.ch.length === cmd.ch.length && open.ch.every((s, i) => s === cmd.ch[i]);
}

/** Open_Vote_Rule (Requirements 4.1, 4.2, 4.7, 4.8, 4.9, 4.11). Returns `state` itself when nothing changes. */
export function nextVoteState(state: VoteState, step: VoteStep): VoteState {
  switch (step.k) {
    case "vote-open":
      if (state.open !== null && isSameVote(state.open, step)) return state;
      return { open: { id: step.id, ch: [...step.ch] }, marked: null };
    case "vote-close":
      return state.open !== null && state.open.id === step.id ? NO_VOTE : state;
    case "joined":
      return NO_VOTE;
  }
}

/** The Vote_Input calls this after sendEvent returned "sent" (Requirement 4.4). */
export function markChoice(state: VoteState, c: number): VoteState {
  if (state.open === null || !Number.isInteger(c) || c < 0 || c >= state.open.ch.length) return state;
  return { open: state.open, marked: c };
}
