import { describe, expect, it } from "vitest";
import { ROUNDS_DEFAULT } from "./limits.ts";
import { runSimulation } from "./simulate.ts";
import type { SimParams } from "./simulate.ts";

const SIM_TEST_TIMEOUT_MS = 60_000;

function params(overrides: Partial<SimParams> & Pick<SimParams, "ghosts">): SimParams {
  return {
    rounds: ROUNDS_DEFAULT,
    skill: { missRate: 0, timingErrorMs: 0 },
    seed: 1,
    ...overrides,
  };
}

describe("runSimulation", () => {
  it("gives escapeRate 1 with a perfect team of 1 ghost over the default rounds (6.3)", { timeout: SIM_TEST_TIMEOUT_MS }, async () => {
    const result = await runSimulation(params({ ghosts: 1 }), {});
    expect(result.escapeRate).toBe(1);
  });

  it("gives escapeRate 1 for a perfect team of 2, 3 and 4 ghosts (6.4)", { timeout: SIM_TEST_TIMEOUT_MS }, async () => {
    for (const ghosts of [2, 3, 4]) {
      const result = await runSimulation(params({ ghosts }), {});
      expect(result.escapeRate, `ghosts ${String(ghosts)}`).toBe(1);
    }
  });

  it("gives escapeRate 0 and a numeric avgTimeCaughtS when every ghost misses (6.5)", { timeout: SIM_TEST_TIMEOUT_MS }, async () => {
    const result = await runSimulation(params({ ghosts: 1, skill: { missRate: 1, timingErrorMs: 0 } }), {});
    expect(result.escapeRate).toBe(0);
    expect(typeof result.avgTimeCaughtS).toBe("number");
  });

  it("gives identical output in every field for the same inputs run twice", { timeout: SIM_TEST_TIMEOUT_MS }, async () => {
    const input = params({ ghosts: 2, rounds: 50, skill: { missRate: 0.25, timingErrorMs: 100 }, seed: 7 });
    const first = await runSimulation(input, {});
    const second = await runSimulation(input, {});
    expect(second).toEqual(first);
  });

  it("rejects when the child runs past a small timeoutMs", { timeout: SIM_TEST_TIMEOUT_MS }, async () => {
    await expect(runSimulation(params({ ghosts: 1 }), {}, { timeoutMs: 1 })).rejects.toThrow(/timed out/);
  });
});
