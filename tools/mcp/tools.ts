// The four Tool handlers of the MCP_Server. Pure apart from the injected
// dependencies: no SDK, no zod and no fs. Every input is checked before any
// Simulation starts, and every refusal is an error result (isError: true).

import type { Skill } from "./jump-plan.ts";
import {
  GHOSTS_MAX,
  GHOSTS_MIN,
  MISS_RATE_MAX,
  ROUNDS_DEFAULT,
  ROUNDS_MAX,
  SEED_DEFAULT,
  SEED_MAX,
  TIMING_ERROR_MAX_MS,
} from "./limits.ts";
import type { SettingValue } from "./settings.ts";
import {
  BALANCE_WHITELIST,
  isBalanceName,
  parseNumericSettings,
} from "./settings.ts";
import type { Overrides, SimParams, SimResult } from "./simulate.ts";

export type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};
export type SettingsGame = "ghost-run" | "spirit-board";

export type ToolDeps = {
  runSimulation: (params: SimParams, overrides: Overrides) => Promise<SimResult>;
  readSettingsFile: (game: SettingsGame) => Promise<string>; // text of games/<game>/constants.ts
  overrides: Record<string, number>; // Setting_Overrides, owned by server.ts
};

type Check<T> = { ok: true; value: T } | { ok: false; message: string };

const ROUNDS_MIN = 1;
const SEED_MIN = 0;

// Balance report rows (Requirement 3.2). Each row uses timingErrorMs 0.
const BALANCE_GHOSTS = [1, 2, 3, 4] as const;
const BALANCE_SKILLS = [
  { name: "perfect", missRate: 0 },
  { name: "good", missRate: 0.1 },
  { name: "casual", missRate: 0.25 },
] as const;

type BalanceRow = { ghosts: number; skill: string; result: SimResult };

function text(message: string): ToolResult {
  return { content: [{ type: "text", text: message }] };
}

function failure(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function fail(message: string): { ok: false; message: string } {
  return { ok: false, message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function inRange(
  value: unknown,
  min: number,
  max: number,
  integer: boolean,
): value is number {
  if (typeof value !== "number") return false;
  if (integer && !Number.isInteger(value)) return false;
  if (!integer && !Number.isFinite(value)) return false;
  return value >= min && value <= max;
}

function checkGhosts(value: unknown): Check<number> {
  if (!inRange(value, GHOSTS_MIN, GHOSTS_MAX, true)) {
    return fail(`ghosts must be an integer from ${GHOSTS_MIN} to ${GHOSTS_MAX}.`);
  }
  return { ok: true, value };
}

// Undefined means the default (Requirement 2.4).
function checkRounds(value: unknown): Check<number> {
  if (value === undefined) return { ok: true, value: ROUNDS_DEFAULT };
  if (!inRange(value, ROUNDS_MIN, ROUNDS_MAX, true)) {
    return fail(`rounds must be an integer from ${ROUNDS_MIN} to ${ROUNDS_MAX}.`);
  }
  return { ok: true, value };
}

// Checks the object, then missRate, then timingErrorMs, in that order.
function checkSkill(value: unknown): Check<Skill> {
  if (!isRecord(value)) {
    return fail("skill must be an object with missRate and timingErrorMs.");
  }
  const missRate = value.missRate;
  if (!inRange(missRate, 0, MISS_RATE_MAX, false)) {
    return fail(`skill.missRate must be a number from 0 to ${MISS_RATE_MAX}.`);
  }
  const timingErrorMs = value.timingErrorMs;
  if (!inRange(timingErrorMs, 0, TIMING_ERROR_MAX_MS, false)) {
    return fail(`skill.timingErrorMs must be a number from 0 to ${TIMING_ERROR_MAX_MS}.`);
  }
  return { ok: true, value: { missRate, timingErrorMs } };
}

// Undefined means the default (Requirement 2.6).
function checkSeed(value: unknown): Check<number> {
  if (value === undefined) return { ok: true, value: SEED_DEFAULT };
  if (!inRange(value, SEED_MIN, SEED_MAX, true)) {
    return fail(`seed must be an integer from ${SEED_MIN} to ${SEED_MAX}.`);
  }
  return { ok: true, value };
}

// Order from design.md section 4: ghosts, rounds, skill, seed.
function checkSimParams(input: Record<string, unknown>): Check<SimParams> {
  const ghosts = checkGhosts(input.ghosts);
  if (!ghosts.ok) return ghosts;
  const rounds = checkRounds(input.rounds);
  if (!rounds.ok) return rounds;
  const skill = checkSkill(input.skill);
  if (!skill.ok) return skill;
  const seed = checkSeed(input.seed);
  if (!seed.ok) return seed;
  return {
    ok: true,
    value: { ghosts: ghosts.value, rounds: rounds.value, skill: skill.value, seed: seed.value },
  };
}

export async function ghostRunSimulate(args: unknown, deps: ToolDeps): Promise<ToolResult> {
  const input = isRecord(args) ? args : {};
  const params = checkSimParams(input);
  if (!params.ok) return failure(params.message);
  try {
    // The spread copies the overrides now, so later set_game_setting calls do not reach this run.
    const result = await deps.runSimulation(params.value, { ...deps.overrides });
    return text(JSON.stringify(result));
  } catch (err) {
    return failure(`Simulation failed: ${errorMessage(err)}`);
  }
}

/** Renders the header and one line per row (design.md section 6). */
export function formatBalanceTable(rows: readonly BalanceRow[]): string {
  const header = ["ghosts", "skill", "escape", "end_gap_m", "snags", "caught_s"];
  const cells = rows.map((row) => [
    String(row.ghosts),
    row.skill,
    row.result.escapeRate.toFixed(2),
    row.result.avgEndGapM.toFixed(2),
    row.result.avgSnags.toFixed(2),
    row.result.avgTimeCaughtS === null ? "-" : row.result.avgTimeCaughtS.toFixed(2),
  ]);
  const all = [header, ...cells];
  const widths = header.map((_, c) => Math.max(...all.map((line) => line[c]?.length ?? 0)));
  const last = header.length - 1;
  return all
    .map((line) =>
      line
        .map((cell, c) => (c === last ? cell : cell.padEnd(widths[c] ?? 0)))
        .join("  "),
    )
    .join("\n");
}

export async function ghostRunBalanceReport(args: unknown, deps: ToolDeps): Promise<ToolResult> {
  const input = isRecord(args) ? args : {};
  const rounds = checkRounds(input.rounds);
  if (!rounds.ok) return failure(rounds.message);
  const seed = checkSeed(input.seed);
  if (!seed.ok) return failure(seed.message);

  const rows: BalanceRow[] = [];
  for (const ghosts of BALANCE_GHOSTS) {
    for (const skill of BALANCE_SKILLS) {
      try {
        // One row at a time. Each row gets its own copy of the overrides.
        const result = await deps.runSimulation(
          { ghosts, rounds: rounds.value, skill: { missRate: skill.missRate, timingErrorMs: 0 }, seed: seed.value },
          { ...deps.overrides },
        );
        rows.push({ ghosts, skill: skill.name, result });
      } catch (err) {
        return failure(
          `Balance report stopped at ghosts ${ghosts}, skill ${skill.name}: ${errorMessage(err)}`,
        );
      }
    }
  }
  return text(formatBalanceTable(rows));
}

type ReadResult = Check<SettingValue[]>;

async function readNumericSettings(deps: ToolDeps, game: SettingsGame): Promise<ReadResult> {
  try {
    return { ok: true, value: parseNumericSettings(await deps.readSettingsFile(game)) };
  } catch (err) {
    return fail(`Could not read games/${game}/constants.ts: ${errorMessage(err)}`);
  }
}

export async function getGameSettings(deps: ToolDeps): Promise<ToolResult> {
  const ghostRun = await readNumericSettings(deps, "ghost-run");
  if (!ghostRun.ok) return failure(ghostRun.message);
  const spiritBoard = await readNumericSettings(deps, "spirit-board");
  if (!spiritBoard.ok) return failure(spiritBoard.message);

  const lines = ghostRun.value.map(({ name, value }) =>
    Object.hasOwn(deps.overrides, name)
      ? `${name} = ${String(deps.overrides[name])} (override; file value ${String(value)})`
      : `${name} = ${String(value)}`,
  );
  for (const { name, value } of spiritBoard.value) {
    lines.push(`${name} = ${String(value)} (read-only)`);
  }
  return text(lines.join("\n"));
}

function notOnList(name: unknown): string {
  return `"${String(name)}" is not on the balance list. Changing it is not allowed.`;
}

// Order: whitelist, type, range, old-value read, store. A refusal stores nothing.
export async function setGameSetting(args: unknown, deps: ToolDeps): Promise<ToolResult> {
  const input = isRecord(args) ? args : {};
  const name = input.name;
  if (typeof name !== "string" || !isBalanceName(name)) return failure(notOnList(name));

  const range = BALANCE_WHITELIST[name];
  const value = input.value;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return failure(`${name} must be a number from ${range.min} to ${range.max}.`);
  }
  if (value < range.min || value > range.max) {
    return failure(
      `${name} must be from ${range.min} to ${range.max} (inclusive). ${String(value)} is outside that range.`,
    );
  }

  let oldValue: number;
  if (Object.hasOwn(deps.overrides, name)) {
    oldValue = deps.overrides[name] ?? 0;
  } else {
    const file = await readNumericSettings(deps, "ghost-run");
    if (!file.ok) return failure(file.message);
    const found = file.value.find((setting) => setting.name === name);
    if (!found) return failure(`${name} was not found in games/ghost-run/constants.ts.`);
    oldValue = found.value;
  }

  deps.overrides[name] = value;
  return text(
    `${name} changed from ${String(oldValue)} to ${String(value)}. The change lasts until the server restarts.`,
  );
}
