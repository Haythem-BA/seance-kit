import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { anyJson, mutatedInputEvent, validInputEvent, voteArgs } from "./test-arbitraries.ts";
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

describe("Event_Builder properties", () => {
  // Feature: controller, Property 6: Event_Builder throws on bad input and otherwise round-trips
  // **Validates: Requirements 5.1, 5.4, 5.8**
  it("voteEvent throws exactly on a bad id or c, and otherwise round-trips through JSON", () => {
    fc.assert(
      fc.property(voteArgs, ([id, c]) => {
        const idOk = Number.isInteger(id) && id >= 0 && id <= Number.MAX_SAFE_INTEGER;
        const cOk = Number.isInteger(c) && c >= 0 && c <= 7;
        if (!idOk || !cOk) {
          expect(() => voteEvent(id, c)).toThrow(RangeError);
          return;
        }
        const payload = voteEvent(id, c);
        expect(Object.keys(payload).sort()).toEqual(["c", "id", "k"]);
        const back = parseEvent(JSON.parse(JSON.stringify(payload)));
        expect(back).toEqual({ ok: true, value: payload });
      }),
      { numRuns: 200 },
    );
  });

  // Feature: controller, Property 6: Event_Builder throws on bad input and otherwise round-trips
  // **Validates: Requirements 5.1, 5.4, 5.8**
  it("every built Input_Event has exactly its fields and round-trips through JSON", () => {
    fc.assert(
      fc.property(validInputEvent, (e) => {
        const payload = e.k === "tap" ? tapEvent() : e.k === "shake" ? shakeEvent() : voteEvent(e.id, e.c);
        expect(payload).toEqual(e);
        expect(Object.keys(payload).length).toBe(e.k === "vote" ? 3 : 1);
        expect(parseEvent(JSON.parse(JSON.stringify(payload)))).toEqual({ ok: true, value: payload });
      }),
      { numRuns: 100 },
    );
  });
});

/** Reference predicate: does the value alone make a valid Input_Event (Requirement 5.2)? */
function referenceAccepts(v: unknown): boolean {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const entries = Object.entries(v);
  const names = entries.map(([name]) => name).sort().join(",");
  const get = (name: string): unknown => entries.find(([n]) => n === name)?.[1];
  const k = get("k");
  if (names === "k") return k === "tap" || k === "shake";
  if (names === "c,id,k") {
    const id = get("id");
    const c = get("c");
    return (
      k === "vote" &&
      typeof id === "number" &&
      Number.isInteger(id) &&
      id >= 0 &&
      id <= 2 ** 53 - 1 &&
      typeof c === "number" &&
      Number.isInteger(c) &&
      c >= 0 &&
      c <= 7
    );
  }
  return false;
}

describe("Event_Parser properties", () => {
  const check = (v: unknown): void => {
    const r = parseEvent(v);
    expect(r.ok).toBe(referenceAccepts(v));
    if (r.ok) {
      // JSON turns -0 into 0, as voteEvent does.
      expect(r.value).toEqual(JSON.parse(JSON.stringify(v)));
      expect(r.value).not.toBe(v);
    }
  };

  // Feature: controller, Property 7: Event_Parser is total and exact
  // **Validates: Requirements 5.2, 5.3, 5.5, 5.7**
  it("does not throw on any JSON value and accepts exactly what the reference accepts", () => {
    fc.assert(fc.property(anyJson, check), { numRuns: 200 });
  });

  // Feature: controller, Property 7: Event_Parser is total and exact
  // **Validates: Requirements 5.2, 5.3, 5.5, 5.7**
  it("does not throw on a valid event with one change and accepts exactly what the reference accepts", () => {
    fc.assert(fc.property(mutatedInputEvent, check), { numRuns: 300 });
  });
});
