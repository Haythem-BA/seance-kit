import { describe, expect, it } from "vitest";
import { voteCloseCommand, voteOpenCommand } from "./commands.ts";
import { markChoice, nextVoteState, NO_VOTE } from "./open-vote.ts";
import type { VoteState } from "./open-vote.ts";

const marked: VoteState = { open: { id: 5, ch: ["a", "b", "c"] }, marked: 1 };

describe("nextVoteState", () => {
  it("opens a vote when there is no Open_Vote", () => {
    expect(nextVoteState(NO_VOTE, voteOpenCommand(5, ["a", "b"]))).toEqual({
      open: { id: 5, ch: ["a", "b"] },
      marked: null,
    });
  });

  it("replaces the vote and clears the mark for a different id", () => {
    expect(nextVoteState(marked, voteOpenCommand(6, ["a", "b", "c"]))).toEqual({
      open: { id: 6, ch: ["a", "b", "c"] },
      marked: null,
    });
  });

  it("replaces the vote and clears the mark for an equal id with other Choices", () => {
    expect(nextVoteState(marked, voteOpenCommand(5, ["a", "c", "b"]))).toEqual({
      open: { id: 5, ch: ["a", "c", "b"] },
      marked: null,
    });
    expect(nextVoteState(marked, voteOpenCommand(5, ["a", "b"])).marked).toBeNull();
  });

  it("returns the same object for a Same_Vote, keeping the mark", () => {
    const next = nextVoteState(marked, voteOpenCommand(5, ["a", "b", "c"]));
    expect(next).toBe(marked);
    expect(next.marked).toBe(1);
  });

  it("clears the vote on a matching close", () => {
    expect(nextVoteState(marked, voteCloseCommand(5))).toBe(NO_VOTE);
  });

  it("returns the same object on a non-matching close", () => {
    expect(nextVoteState(marked, voteCloseCommand(4))).toBe(marked);
  });

  it("returns the same object on a close with no Open_Vote", () => {
    expect(nextVoteState(NO_VOTE, voteCloseCommand(5))).toBe(NO_VOTE);
  });

  it("clears everything on joined", () => {
    expect(nextVoteState(marked, { k: "joined" })).toBe(NO_VOTE);
    expect(nextVoteState(NO_VOTE, { k: "joined" })).toBe(NO_VOTE);
  });
});

describe("markChoice", () => {
  it("returns the same object with no Open_Vote", () => {
    expect(markChoice(NO_VOTE, 0)).toBe(NO_VOTE);
  });

  it("returns the same object for an out-of-range index", () => {
    expect(markChoice(marked, 3)).toBe(marked);
    expect(markChoice(marked, -1)).toBe(marked);
    expect(markChoice(marked, 0.5)).toBe(marked);
  });

  it("marks a valid index", () => {
    expect(markChoice(marked, 2)).toEqual({ open: marked.open, marked: 2 });
  });
});
