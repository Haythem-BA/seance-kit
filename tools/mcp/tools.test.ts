import { describe, expect, it } from "vitest";
import type { Overrides, SimParams, SimResult } from "./simulate.ts";
import {
  getGameSettings,
  ghostRunBalanceReport,
  ghostRunSimulate,
  setGameSetting,
  type SettingsGame,
  type ToolDeps,
  type ToolResult,
} from "./tools.ts";

const SIM: SimResult = { escapeRate: 0.5, avgEndGapM: 12, avgSnags: 1, avgTimeCaughtS: 30 };

const GHOST_TEXT = [
  "export const ROUND_S = 60;",
  "export const OBSTACLE_COUNT = 20;",
  "export const GHOST_SPACING_S = 0.35;",
  "export const JUMP_WINDOW_S = 0.45;",
  "export const START_GAP_M_1 = 10;",
  "export const SNAG_GAP_M_1 = -3;",
  'export const LABEL = "text";',
].join("\n");

const SPIRIT_TEXT = [
  "export const CANDLE_START_MS = 180_000; // comment",
  "export const ROUND_TICKS = 12;",
].join("\n");

type Call = { params: SimParams; overrides: Overrides };

// A fake runner and a fake settings reader. Both only record what they receive.
function makeFake(runner?: (params: SimParams, overrides: Overrides) => Promise<SimResult>) {
  const runs: Call[] = [];
  const reads: SettingsGame[] = [];
  const deps: ToolDeps = {
    runSimulation: (params, overrides) => {
      runs.push({ params, overrides });
      return runner ? runner(params, overrides) : Promise.resolve(SIM);
    },
    readSettingsFile: (game) => {
      reads.push(game);
      return Promise.resolve(game === "ghost-run" ? GHOST_TEXT : SPIRIT_TEXT);
    },
    overrides: {},
  };
  return { deps, runs, reads };
}

function textOf(result: ToolResult): string {
  return result.content.map((part) => part.text).join("\n");
}

const validSkill = { missRate: 0, timingErrorMs: 0 };

describe("ghostRunSimulate validation", () => {
  it.each<[string, unknown, string]>([
    ["ghosts 0", { ghosts: 0, skill: validSkill }, "ghosts must be an integer from 1 to 4"],
    ["ghosts 5", { ghosts: 5, skill: validSkill }, "ghosts must be an integer from 1 to 4"],
    ["ghosts 1.5", { ghosts: 1.5, skill: validSkill }, "ghosts must be an integer from 1 to 4"],
    ["ghosts as a string", { ghosts: "2", skill: validSkill }, "ghosts must be an integer from 1 to 4"],
    ["ghosts missing", { skill: validSkill }, "ghosts must be an integer from 1 to 4"],
    ["rounds 0", { ghosts: 1, rounds: 0, skill: validSkill }, "rounds must be an integer from 1 to 1000"],
    ["rounds 1001", { ghosts: 1, rounds: 1001, skill: validSkill }, "rounds must be an integer from 1 to 1000"],
    ["rounds 2.5", { ghosts: 1, rounds: 2.5, skill: validSkill }, "rounds must be an integer from 1 to 1000"],
    ["skill missing", { ghosts: 1 }, "skill must be an object"],
    ["skill a string", { ghosts: 1, skill: "x" }, "skill must be an object"],
    ["missRate NaN", { ghosts: 1, skill: { missRate: NaN, timingErrorMs: 0 } }, "skill.missRate must be a number from 0 to 1"],
    ["missRate 1.1", { ghosts: 1, skill: { missRate: 1.1, timingErrorMs: 0 } }, "skill.missRate must be a number from 0 to 1"],
    ["missRate -0.1", { ghosts: 1, skill: { missRate: -0.1, timingErrorMs: 0 } }, "skill.missRate must be a number from 0 to 1"],
    ["timingErrorMs 451", { ghosts: 1, skill: { missRate: 0, timingErrorMs: 451 } }, "skill.timingErrorMs must be a number from 0 to 450"],
    ["timingErrorMs -1", { ghosts: 1, skill: { missRate: 0, timingErrorMs: -1 } }, "skill.timingErrorMs must be a number from 0 to 450"],
    ["timingErrorMs Infinity", { ghosts: 1, skill: { missRate: 0, timingErrorMs: Infinity } }, "skill.timingErrorMs must be a number from 0 to 450"],
    ["seed -1", { ghosts: 1, skill: validSkill, seed: -1 }, "seed must be an integer from 0 to 4294967295"],
    ["seed 4294967296", { ghosts: 1, skill: validSkill, seed: 4294967296 }, "seed must be an integer from 0 to 4294967295"],
    ["seed 1.5", { ghosts: 1, skill: validSkill, seed: 1.5 }, "seed must be an integer from 0 to 4294967295"],
  ])("refuses %s as an error and runs no Simulation", async (_label, args, fragment) => {
    const fake = makeFake();
    const result = await ghostRunSimulate(args, fake.deps);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain(fragment);
    expect(fake.runs).toHaveLength(0);
  });

  it("checks ghosts before the other fields", async () => {
    const fake = makeFake();
    const result = await ghostRunSimulate(
      { ghosts: 9, rounds: 0, skill: { missRate: 5 }, seed: -1 },
      fake.deps,
    );
    expect(textOf(result)).toContain("ghosts must be");
    expect(fake.runs).toHaveLength(0);
  });

  it("checks the skill object before seed", async () => {
    const fake = makeFake();
    const result = await ghostRunSimulate({ ghosts: 1, seed: -1 }, fake.deps);
    expect(textOf(result)).toContain("skill must be an object");
    expect(fake.runs).toHaveLength(0);
  });

  it("accepts the range ends for each field", async () => {
    const fake = makeFake();
    const ends = [
      { ghosts: 1, rounds: 1, skill: { missRate: 0, timingErrorMs: 0 }, seed: 0 },
      { ghosts: 4, rounds: 1000, skill: { missRate: 1, timingErrorMs: 450 }, seed: 4294967295 },
    ];
    for (const args of ends) {
      const result = await ghostRunSimulate(args, fake.deps);
      expect(result.isError).toBeUndefined();
    }
    expect(fake.runs).toHaveLength(2);
    expect(fake.runs[1]?.params).toEqual(ends[1]);
  });
});

describe("ghostRunSimulate defaults and result", () => {
  it("uses rounds 200 when rounds is omitted", async () => {
    const fake = makeFake();
    await ghostRunSimulate({ ghosts: 2, skill: validSkill }, fake.deps);
    expect(fake.runs[0]?.params.rounds).toBe(200);
  });

  it("uses seed 1 when seed is omitted", async () => {
    const fake = makeFake();
    await ghostRunSimulate({ ghosts: 2, skill: validSkill }, fake.deps);
    expect(fake.runs[0]?.params.seed).toBe(1);
  });

  it("passes a given seed through unchanged", async () => {
    const fake = makeFake();
    await ghostRunSimulate({ ghosts: 2, skill: validSkill, seed: 9 }, fake.deps);
    expect(fake.runs[0]?.params).toEqual({ ghosts: 2, rounds: 200, skill: validSkill, seed: 9 });
  });

  it("returns the SimResult as JSON text, with null kept as null", async () => {
    const noCaught: SimResult = { escapeRate: 1, avgEndGapM: 10, avgSnags: 0, avgTimeCaughtS: null };
    const fake = makeFake(() => Promise.resolve(noCaught));
    const result = await ghostRunSimulate({ ghosts: 1, skill: validSkill }, fake.deps);
    expect(result.isError).toBeUndefined();
    expect(JSON.parse(textOf(result))).toEqual(noCaught);
  });

  it("turns a runner failure into an error result", async () => {
    const fake = makeFake(() => Promise.reject(new Error("boom")));
    const result = await ghostRunSimulate({ ghosts: 1, skill: validSkill }, fake.deps);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("boom");
  });
});

describe("ghostRunBalanceReport", () => {
  it("calls the runner 12 times in order: ghosts 1 to 4, then perfect, good, casual", async () => {
    const fake = makeFake();
    const result = await ghostRunBalanceReport({}, fake.deps);
    expect(result.isError).toBeUndefined();
    const seen = fake.runs.map((c) => [c.params.ghosts, c.params.skill.missRate, c.params.skill.timingErrorMs]);
    expect(seen).toEqual([
      [1, 0, 0], [1, 0.1, 0], [1, 0.25, 0],
      [2, 0, 0], [2, 0.1, 0], [2, 0.25, 0],
      [3, 0, 0], [3, 0.1, 0], [3, 0.25, 0],
      [4, 0, 0], [4, 0.1, 0], [4, 0.25, 0],
    ]);
  });

  it("uses rounds 200 and seed 1 by default, and passes seed 9 through", async () => {
    const defaults = makeFake();
    await ghostRunBalanceReport({}, defaults.deps);
    expect(defaults.runs.every((c) => c.params.rounds === 200 && c.params.seed === 1)).toBe(true);

    const given = makeFake();
    await ghostRunBalanceReport({ seed: 9 }, given.deps);
    expect(given.runs).toHaveLength(12);
    expect(given.runs.every((c) => c.params.seed === 9)).toBe(true);
  });

  it("refuses a bad rounds or seed before any runner call", async () => {
    const badRounds = makeFake();
    const roundsResult = await ghostRunBalanceReport({ rounds: 0 }, badRounds.deps);
    expect(roundsResult.isError).toBe(true);
    expect(textOf(roundsResult)).toContain("rounds must be an integer from 1 to 1000");
    expect(badRounds.runs).toHaveLength(0);

    const badSeed = makeFake();
    const seedResult = await ghostRunBalanceReport({ seed: -1 }, badSeed.deps);
    expect(seedResult.isError).toBe(true);
    expect(textOf(seedResult)).toContain("seed must be an integer from 0 to 4294967295");
    expect(badSeed.runs).toHaveLength(0);
  });

  it("runs the rows one after another", async () => {
    const started: number[] = [];
    const releases: (() => void)[] = [];
    const fake = makeFake((params) => {
      started.push(params.ghosts);
      return new Promise<SimResult>((resolve) => {
        releases.push(() => resolve(SIM));
      });
    });
    const pending = ghostRunBalanceReport({}, fake.deps);
    for (let i = 0; i < 12; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(started).toHaveLength(i + 1);
      releases[i]?.();
    }
    const result = await pending;
    expect(result.isError).toBeUndefined();
  });

  it("prints the header and 12 rows, with - for a null caught_s", async () => {
    const fake = makeFake((params) =>
      Promise.resolve(
        params.skill.missRate === 0
          ? { escapeRate: 1, avgEndGapM: 10.42, avgSnags: 0, avgTimeCaughtS: null }
          : { escapeRate: 0.91, avgEndGapM: 9.8, avgSnags: 0.14, avgTimeCaughtS: 41.2 },
      ),
    );
    const result = await ghostRunBalanceReport({}, fake.deps);
    const lines = textOf(result).split("\n");
    expect(lines).toHaveLength(13);
    expect(lines[0]).toBe("ghosts  skill    escape  end_gap_m  snags  caught_s");
    expect(lines.slice(1)).toEqual([
      "1       perfect  1.00    10.42      0.00   -",
      "1       good     0.91    9.80       0.14   41.20",
      "1       casual   0.91    9.80       0.14   41.20",
      "2       perfect  1.00    10.42      0.00   -",
      "2       good     0.91    9.80       0.14   41.20",
      "2       casual   0.91    9.80       0.14   41.20",
      "3       perfect  1.00    10.42      0.00   -",
      "3       good     0.91    9.80       0.14   41.20",
      "3       casual   0.91    9.80       0.14   41.20",
      "4       perfect  1.00    10.42      0.00   -",
      "4       good     0.91    9.80       0.14   41.20",
      "4       casual   0.91    9.80       0.14   41.20",
    ]);
  });

  it("stops at the first failing row and names it, with no table", async () => {
    let calls = 0;
    const fake = makeFake(() => {
      calls += 1;
      return calls === 5 ? Promise.reject(new Error("row broke")) : Promise.resolve(SIM);
    });
    const result = await ghostRunBalanceReport({}, fake.deps);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("ghosts 2, skill good");
    expect(textOf(result)).toContain("row broke");
    expect(fake.runs).toHaveLength(5);
  });

  it("gives each row its own copy of the overrides", async () => {
    const fake = makeFake();
    fake.deps.overrides.JUMP_WINDOW_S = 0.3;
    await ghostRunBalanceReport({}, fake.deps);
    expect(fake.runs).toHaveLength(12);
    for (const call of fake.runs) {
      expect(call.overrides).toEqual({ JUMP_WINDOW_S: 0.3 });
      expect(call.overrides).not.toBe(fake.deps.overrides);
    }
    expect(fake.runs[0]?.overrides).not.toBe(fake.runs[1]?.overrides);
  });
});

describe("getGameSettings", () => {
  it("lists ghost-run values, marks an override with its file value, and marks Spirit Board lines read-only", async () => {
    const fake = makeFake();
    fake.deps.overrides.JUMP_WINDOW_S = 0.3;
    const result = await getGameSettings(fake.deps);
    expect(result.isError).toBeUndefined();
    expect(textOf(result).split("\n")).toEqual([
      "ROUND_S = 60",
      "OBSTACLE_COUNT = 20",
      "GHOST_SPACING_S = 0.35",
      "JUMP_WINDOW_S = 0.3 (override; file value 0.45)",
      "START_GAP_M_1 = 10",
      "SNAG_GAP_M_1 = -3",
      "CANDLE_START_MS = 180000 (read-only)",
      "ROUND_TICKS = 12 (read-only)",
    ]);
  });

  it("shows no override marker when nothing is overridden", async () => {
    const fake = makeFake();
    const result = await getGameSettings(fake.deps);
    expect(textOf(result)).not.toContain("override");
    expect(fake.reads).toEqual(["ghost-run", "spirit-board"]);
  });

  it("names the file when a read fails", async () => {
    const deps: ToolDeps = {
      runSimulation: () => Promise.resolve(SIM),
      readSettingsFile: (game) =>
        game === "ghost-run" ? Promise.reject(new Error("gone")) : Promise.resolve(SPIRIT_TEXT),
      overrides: {},
    };
    const result = await getGameSettings(deps);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("games/ghost-run/constants.ts");
  });
});

describe("setGameSetting", () => {
  it("stores the value and reports the old and new values", async () => {
    const fake = makeFake();
    const result = await setGameSetting({ name: "JUMP_WINDOW_S", value: 0.3 }, fake.deps);
    expect(result.isError).toBeUndefined();
    expect(textOf(result)).toBe(
      "JUMP_WINDOW_S changed from 0.45 to 0.3. The change lasts until the server restarts.",
    );
    expect(fake.deps.overrides).toEqual({ JUMP_WINDOW_S: 0.3 });
  });

  it("stores a numbered gap name inside its range and reports the old and new values", async () => {
    const fake = makeFake();
    const result = await setGameSetting({ name: "START_GAP_M_1", value: 20 }, fake.deps);
    expect(result.isError).toBeUndefined();
    expect(textOf(result)).toBe(
      "START_GAP_M_1 changed from 10 to 20. The change lasts until the server restarts.",
    );
    expect(fake.deps.overrides).toEqual({ START_GAP_M_1: 20 });
  });

  it.each(["START_GAP_M", "SNAG_GAP_M", "CLEAN_PASS_GAP_M"])(
    "refuses the old name %s with an error and stores no override",
    async (name) => {
      const fake = makeFake();
      const result = await setGameSetting({ name, value: 1 }, fake.deps);
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain(`"${name}" is not on the balance list`);
      expect(fake.deps.overrides).toEqual({});
      expect(fake.reads).toHaveLength(0);
    },
  );

  it("uses the current override as the old value on a second change", async () => {
    const fake = makeFake();
    await setGameSetting({ name: "JUMP_WINDOW_S", value: 0.3 }, fake.deps);
    const second = await setGameSetting({ name: "JUMP_WINDOW_S", value: 0.2 }, fake.deps);
    expect(textOf(second)).toContain("changed from 0.3 to 0.2");
    expect(fake.deps.overrides.JUMP_WINDOW_S).toBe(0.2);
  });

  it("accepts the range ends 0.1 and 1 and refuses 0.05 and 1.01", async () => {
    const fake = makeFake();
    for (const value of [0.1, 1]) {
      const result = await setGameSetting({ name: "JUMP_WINDOW_S", value }, fake.deps);
      expect(result.isError).toBeUndefined();
    }
    for (const value of [0.05, 1.01]) {
      const before = { ...fake.deps.overrides };
      const result = await setGameSetting({ name: "JUMP_WINDOW_S", value }, fake.deps);
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain("from 0.1 to 1");
      expect(fake.deps.overrides).toEqual(before);
    }
  });

  it.each<[string, unknown]>([
    ["a string", "0.5"],
    ["null", null],
    ["Infinity", Infinity],
    ["NaN", NaN],
    ["undefined", undefined],
    ["a boolean", true],
  ])("refuses a non-numeric value (%s) and stores nothing", async (_label, value) => {
    const fake = makeFake();
    const result = await setGameSetting({ name: "JUMP_WINDOW_S", value }, fake.deps);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("JUMP_WINDOW_S must be a number from 0.1 to 1");
    expect(fake.deps.overrides).toEqual({});
    expect(fake.reads).toHaveLength(0);
  });

  it.each(["RNG_MULTIPLIER", "MAX_GHOSTS", "FLICK_FLASH_MS", "CANDLE_START_MS", "NOPE"])(
    "refuses %s as not on the list and stores nothing",
    async (name) => {
      const fake = makeFake();
      const result = await setGameSetting({ name, value: 1 }, fake.deps);
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain(`"${name}" is not on the balance list`);
      expect(fake.deps.overrides).toEqual({});
      expect(fake.reads).toHaveLength(0);
    },
  );

  it("checks the whitelist before the type", async () => {
    const fake = makeFake();
    const result = await setGameSetting({ name: "RNG_MULTIPLIER", value: "x" }, fake.deps);
    expect(textOf(result)).toContain("is not on the balance list");
  });

  it("refuses a missing or non-string name", async () => {
    const fake = makeFake();
    const result = await setGameSetting({ value: 1 }, fake.deps);
    expect(result.isError).toBe(true);
    expect(fake.deps.overrides).toEqual({});
  });

  it("stores nothing when the old value cannot be read", async () => {
    const deps: ToolDeps = {
      runSimulation: () => Promise.resolve(SIM),
      readSettingsFile: () => Promise.reject(new Error("unreadable")),
      overrides: {},
    };
    const result = await setGameSetting({ name: "JUMP_WINDOW_S", value: 0.3 }, deps);
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("games/ghost-run/constants.ts");
    expect(deps.overrides).toEqual({});
  });

  it("snapshot: a change made while a run is pending does not reach that run", async () => {
    const releases: (() => void)[] = [];
    const fake = makeFake(
      () =>
        new Promise<SimResult>((resolve) => {
          releases.push(() => resolve(SIM));
        }),
    );
    const pending = ghostRunSimulate({ ghosts: 1, skill: validSkill }, fake.deps);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fake.runs).toHaveLength(1);

    const change = await setGameSetting({ name: "JUMP_WINDOW_S", value: 0.3 }, fake.deps);
    expect(change.isError).toBeUndefined();
    releases[0]?.();
    await pending;

    expect(fake.runs[0]?.overrides).toEqual({});
    expect(fake.runs[0]?.overrides).not.toBe(fake.deps.overrides);

    const second = ghostRunSimulate({ ghosts: 1, skill: validSkill }, fake.deps);
    releases[1]?.();
    await second;
    expect(fake.runs[1]?.overrides).toEqual({ JUMP_WINDOW_S: 0.3 });
  });
});
