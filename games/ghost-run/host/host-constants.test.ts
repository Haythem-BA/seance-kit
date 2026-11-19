import { describe, expect, it } from "vitest";
import { MAX_GHOSTS } from "../constants.ts";
import { DT_S, HOST_TICK_MS, PHANTOM_JOIN_LIMIT_MS, SEATS } from "./host-constants.ts";

describe("ghost-run host constants", () => {
  // Requirement 3.2: one step per Tick, so the step length matches the Tick period.
  it("makes DT_S in milliseconds equal HOST_TICK_MS", () => {
    expect(DT_S * 1000).toBe(HOST_TICK_MS);
  });

  it("sets the Tick period, the join limit and the seat count", () => {
    expect(HOST_TICK_MS).toBe(50);
    expect(PHANTOM_JOIN_LIMIT_MS).toBe(5000);
    expect(SEATS).toBe(4);
  });

  // The host reads this file, not the rules, so SEATS must match MAX_GHOSTS.
  it("makes SEATS equal MAX_GHOSTS from constants.ts", () => {
    expect(SEATS).toBe(MAX_GHOSTS);
  });
});
