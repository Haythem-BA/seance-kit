import { describe, expect, it } from "vitest";
import {
  MAX_VOTE_ID,
  isChoiceIndex,
  isVoteId,
  parseEvent,
  shakeEvent,
  tapEvent,
  voteEvent,
} from "./events.ts";

describe("parseEvent", () => {
  it("accepts the three shapes and returns fresh objects", () => {
    const input = { k: "vote", id: 3, c: 7 };
    const r = parseEvent(input);
    expect(r).toEqual({ ok: true, value: { k: "vote", id: 3, c: 7 } });
    expect(r.ok && r.value).not.toBe(input);
    expect(parseEvent({ k: "tap" })).toEqual({ ok: true, value: tapEvent() });
    expect(parseEvent({ k: "shake" })).toEqual({ ok: true, value: shakeEvent() });
  });

  it.each([
    ["an unknown k", { k: "Tap" }],
    ["an extra field", { k: "tap", x: 1 }],
    ["a missing field", { k: "vote", id: 1 }],
    ["a negative id", { k: "vote", id: -1, c: 0 }],
    ["a non-whole id", { k: "vote", id: 1.5, c: 0 }],
    ["a negative c", { k: "vote", id: 1, c: -1 }],
    ["a non-whole c", { k: "vote", id: 1, c: 0.5 }],
    ["null", null],
    ["an array", []],
  ])("rejects %s", (_name, payload) => {
    expect(parseEvent(payload).ok).toBe(false);
  });

  it("rejects an own __proto__ key", () => {
    const payload = JSON.parse('{"k":"tap","__proto__":{"k":"tap"}}');
    expect(parseEvent(payload).ok).toBe(false);
  });
});

describe("voteEvent", () => {
  it("builds a vote and turns -0 into 0", () => {
    const e = voteEvent(-0, -0);
    expect(Object.is(e.id, 0) && Object.is(e.c, 0)).toBe(true);
  });

  it.each([-1, 1.5, MAX_VOTE_ID + 1])("throws a RangeError for id %s", (id) => {
    expect(() => voteEvent(id, 0)).toThrow(RangeError);
  });

  it.each([-1, 8])("throws a RangeError for c %s", (c) => {
    expect(() => voteEvent(0, c)).toThrow(RangeError);
  });

  it("exports the checks", () => {
    expect(isVoteId(MAX_VOTE_ID)).toBe(true);
    expect(isChoiceIndex(7)).toBe(true);
    expect(isChoiceIndex(8)).toBe(false);
  });
});
