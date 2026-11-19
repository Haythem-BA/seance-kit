import { describe, expect, it } from "vitest";
import type { PlayerId } from "../../../kit/sync/messages.ts";
import {
  countJumps,
  startCounters,
  storeBaseline,
  validCounter,
  type Counters,
} from "./jump-input.ts";

const A: PlayerId = 1;
const B: PlayerId = 2;

function counterOf(counters: Counters, id: PlayerId) {
  const c = counters.get(id);
  if (c === undefined) throw new Error(`no counter for ${id}`);
  return c;
}

describe("validCounter", () => {
  // Requirements 4.1, 4.2: only v[0] counts, and it must be a non-negative integer.
  it("accepts a non-negative integer in v[0] and ignores v[1]", () => {
    expect(validCounter([3, 1])).toBe(3);
  });

  it("rejects a negative integer", () => {
    expect(validCounter([-1, 0])).toBeNull();
  });

  it("rejects a non-integer", () => {
    expect(validCounter([1.5, 0])).toBeNull();
  });

  it("rejects a string", () => {
    expect(validCounter(["3"] as unknown as number[])).toBeNull();
  });

  it("rejects an empty input", () => {
    expect(validCounter([])).toBeNull();
  });
});

describe("countJumps", () => {
  // Requirement 4.5: last 5, received 8 gives three events at the same time, and last becomes 8.
  it("emits one event per step up and sets last to the new counter", () => {
    const start = startCounters(
      storeBaseline(new Map(), A, 5),
      new Set([A]),
    );
    const { counters, events } = countJumps(start, A, 8, 0, 2.5);
    expect(events).toEqual([
      { ghost: 0, time: 2.5 },
      { ghost: 0, time: 2.5 },
      { ghost: 0, time: 2.5 },
    ]);
    expect(counterOf(counters, A).last).toBe(8);
    expect(counterOf(counters, A).baseline).toBe(8);
  });

  // Requirement 4.6: a counter that does not rise gives no event, and still sets last and baseline.
  it("emits no event when the counter does not rise, and sets last", () => {
    const start = startCounters(
      storeBaseline(new Map(), A, 5),
      new Set([A]),
    );
    const { counters, events } = countJumps(start, A, 5, 0, 1);
    expect(events).toEqual([]);
    expect(counterOf(counters, A).last).toBe(5);
    expect(counterOf(counters, A).baseline).toBe(5);
  });
});

describe("storeBaseline and startCounters", () => {
  // Requirement 4.3: input in the lobby or ended phase stores the baseline and emits nothing.
  it("stores the baseline from a lobby or ended input and emits no event", () => {
    const counters = storeBaseline(new Map(), A, 7);
    expect(counterOf(counters, A)).toEqual({ baseline: 7, last: 0 });
  });

  // Requirement 4.4: round start sets last to the baseline.
  it("sets last to the baseline at round start", () => {
    const stored = storeBaseline(new Map(), A, 7);
    const counters = startCounters(stored, new Set([A]));
    expect(counterOf(counters, A).last).toBe(7);
  });

  // Requirement 4.4: a Phone with no baseline starts at last 0.
  it("sets last to 0 at round start for a Phone with no baseline", () => {
    const counters = startCounters(new Map(), new Set([B]));
    expect(counterOf(counters, B)).toEqual({ baseline: 0, last: 0 });
  });
});
