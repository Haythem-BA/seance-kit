import { describe, expect, it } from "vitest";
import { allVoted, leaders, pickPicture, secondsLeft } from "./vote.ts";

describe("leaders", () => {
  it("returns every Picture with the most votes when there is a tie", () => {
    expect(leaders([2, 5, 2, 5, 0])).toEqual([2, 5]);
  });

  it("returns the single Picture with the most votes", () => {
    expect(leaders([4, 4, 1])).toEqual([4]);
  });

  it("returns [] when there is no vote", () => {
    expect(leaders([])).toEqual([]);
  });
});

describe("pickPicture", () => {
  it("picks from the leaders with a fixed random source", () => {
    // Leaders are 2 and 5. random() = 0.99 picks the last one.
    expect(pickPicture([2, 5, 2, 5, 0], () => 0)).toBe(2);
    expect(pickPicture([2, 5, 2, 5, 0], () => 0.99)).toBe(5);
  });

  it("picks from all 7 Pictures when there is no vote", () => {
    expect(pickPicture([], () => 0)).toBe(0);
    expect(pickPicture([], () => 0.99)).toBe(6);
  });
});

describe("secondsLeft", () => {
  it("rounds up to whole seconds", () => {
    expect(secondsLeft(10000, 0)).toBe(10);
    expect(secondsLeft(10000, 1)).toBe(10);
    expect(secondsLeft(10000, 9001)).toBe(1);
  });

  it("is never below 0", () => {
    expect(secondsLeft(10000, 10000)).toBe(0);
    expect(secondsLeft(10000, 12000)).toBe(0);
  });
});

describe("allVoted", () => {
  it("is false when there are no players", () => {
    expect(allVoted([], new Set<number>())).toBe(false);
  });

  it("is true only when every connected player has voted", () => {
    expect(allVoted([1, 2], new Set([1, 2]))).toBe(true);
    expect(allVoted([1, 2], new Set([1]))).toBe(false);
  });
});
