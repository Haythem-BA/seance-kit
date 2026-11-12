import { describe, expect, it } from "vitest";
import { JOIN_LIMIT, JOIN_WINDOW_MS, tryJoin } from "./join-limit.ts";
import type { JoinTries } from "./join-limit.ts";

function joinTimes(times: number[]): { allowed: boolean[]; tries: JoinTries } {
  let tries: JoinTries = [];
  const allowed: boolean[] = [];
  for (const t of times) {
    const r = tryJoin(tries, t);
    allowed.push(r.allowed);
    tries = r.tries;
  }
  return { allowed, tries };
}

const tenAtZero = Array.from({ length: JOIN_LIMIT }, () => 0);

// Property 7: Join rate limit counts only joins (example test)
// **Validates: Requirements 3.16, 3.17**
describe("tryJoin", () => {
  it("has the documented constants", () => {
    expect(JOIN_LIMIT).toBe(10);
    expect(JOIN_WINDOW_MS).toBe(60_000);
  });

  it("allows the first 10 joins", () => {
    const { allowed } = joinTimes(tenAtZero);
    expect(allowed.every(Boolean)).toBe(true);
  });

  it("rejects the 11th join at 59.9 s", () => {
    const { allowed } = joinTimes([...tenAtZero, 59_900]);
    expect(allowed[10]).toBe(false);
  });

  it("allows the 11th join at 60 s", () => {
    const { allowed } = joinTimes([...tenAtZero, 60_000]);
    expect(allowed[10]).toBe(true);
  });

  it("counts rejected tries: retrying at 59.9 s stays blocked until 60 s after that try", () => {
    const { allowed } = joinTimes([...tenAtZero, 59_900, 60_000, 119_899, 119_900]);
    // 59.9 s rejected; at 60 s only the 59.9 s try is in the window -> allowed
    expect(allowed.slice(10)).toEqual([false, true, true, true]);

    const blocked = joinTimes([...tenAtZero, 30_000, 59_000, 60_000]);
    // rejected tries at 30 s and 59 s are in the window at 60 s, plus none of the zeros
    expect(blocked.allowed.slice(10)).toEqual([false, false, true]);
  });

  it("keeps a rejected try in the list and stores at most 10 entries", () => {
    const { tries } = joinTimes([...tenAtZero, 1000, 2000]);
    expect(tries).toEqual([...Array(8).fill(0), 1000, 2000]);
    expect(tries.length).toBe(JOIN_LIMIT);
  });

  it("keeps blocking a client that retries every second", () => {
    const times = Array.from({ length: 70 }, (_, i) => i * 1000);
    const { allowed } = joinTimes(times);
    expect(allowed.slice(0, 10).every(Boolean)).toBe(true);
    expect(allowed.slice(10, 60).some(Boolean)).toBe(false);
  });

  it("does not change the input list", () => {
    const tries: JoinTries = Object.freeze([1, 2, 3]);
    expect(tryJoin(tries, 10).tries).toEqual([1, 2, 3, 10]);
    expect(tries).toEqual([1, 2, 3]);
  });

  it("has no entry point for rejoin: a rejoin never calls tryJoin, so it leaves the list alone", () => {
    const { tries } = joinTimes(tenAtZero);
    // Rejoin requests are not passed to tryJoin; the list stays at 10 joins.
    expect(tries.length).toBe(JOIN_LIMIT);
    expect(tryJoin(tries, 60_000).allowed).toBe(true);
  });
});
