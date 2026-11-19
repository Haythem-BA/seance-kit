# Implementation Plan: seance-kit-mcp

## Overview

The plan has six build tasks, then a checkpoint (task 7). It follows the order in `design.md`: dependencies and the settings parser, the override seam, the jump plan and simulation runner, the tool logic, the MCP server with its smoke test, and the Kiro wiring and docs. Each build task leaves the repo compiling with all tests passing. `requirements.md` and `design.md` are approved and are not changed by this plan.

All tests are example tests. The plan has no property-based tests (Requirement 6.8). Requirement 7 is skipped, so no task builds `phantoms_join_room`. Tests that spawn a child process or run a Simulation use a 60 s test timeout.

## Tasks

- [x] 1. Dependencies, tsconfig, limits and settings parser
  - Run `npm install --save-exact @modelcontextprotocol/sdk@1.32.2 zod@4.6.7` at the workspace root. This updates the root `package.json` and `package-lock.json`. Create no `package.json` or lockfile under `tools/mcp/`.
  - Add `"tools"` to the `include` list in `tsconfig.json`.
  - Create `tools/mcp/limits.ts` with the constants table from `design.md`: the ghost, rounds, miss rate, timing, seed, timeout and worker tick values. It imports nothing.
  - Create `tools/mcp/settings.ts`. It exports `parseNumericSettings`, `BALANCE_WHITELIST` (the eight names with the ranges from Requirement 4.3) and `isBalanceName`.
  - Create `tools/mcp/settings.test.ts`. Test the parser on sample lines: `NAME = 5;`, `NAME = -3;`, `NAME = 180_000; // comment`, and skipped lines for a string and a `{ min, max }` object. Test that the whitelist has exactly eight names with their ranges. Test the parser on the real `games/ghost-run/constants.ts` (`RNG_RANGE` is 4294967296) and on the real `games/spirit-board/constants.ts` (`CANDLE_START_MS` is 180000).
  - _Requirements: 1.4, 1.9, 2.2, 2.3, 2.5, 2.6, 4.1, 4.2, 4.3_

- [x] 2. Override seam
  - Create `tools/mcp/override-hook.ts`. It exports `initialize`, `load` and the pure function `rewriteConstants`. `load` rewrites the source of `games/ghost-run/constants.ts` only. Every other URL passes through `nextLoad` unchanged.
  - Create `tools/mcp/register-overrides.ts`. It reads `SEANCE_OVERRIDES` on the main thread and calls `register` with the parsed object as `data`.
  - Create `tools/mcp/override-hook.test.ts`. Start a child with `--import` that prints `JUMP_WINDOW_S`. With no overrides the output is `0.45`. With `{"JUMP_WINDOW_S":0.2}` the output is `0.2`. With `{"NOPE":1}` the child exits non-zero and stderr contains `NOPE`. With `{"JUMP_WINDOW_S":"x"}` the child exits non-zero and stderr names `JUMP_WINDOW_S`.
  - _Requirements: 1.6, 4.8_

- [x] 3. Jump plan, worker and simulation runner
  - Create `tools/mcp/jump-plan.ts`. `planJumps` draws, for each ghost in index order and then for each obstacle in order, one miss draw. A timing draw follows only when the jump is not missed. The timing error is `(2u - 1) * timingErrorMs`, where `u` is in [0, 1).
  - Create `tools/mcp/jump-plan.test.ts`. Test that `missRate` 1 gives no jumps. Test that `missRate` 0 with `timingErrorMs` 0 gives `arrivalTime` for each ghost and obstacle. Test the fixed draw count and order.
  - Create `tools/mcp/sim-worker.ts`. It takes the `SimParams` JSON as its argument. It runs `rounds` Rounds through `createRoundHost` with the fakes in `tests/helpers/ghost-run-fakes.ts`, seeding Round `r` with `seed + r`. On success it prints one JSON line with the four `SimResult` fields on stdout. On failure it writes a message to stderr and sets `process.exitCode = 1`. It never calls `process.exit`.
  - Create `tools/mcp/simulate.ts`. `runSimulation(params, overrides, { timeoutMs })` spawns `process.execPath` with `--disable-warning=ExperimentalWarning` and `--import` pointing at `register-overrides.ts`. It passes the overrides in `SEANCE_OVERRIDES`. On timeout it kills the child. The default timeout is `SIM_TIMEOUT_MS`. It parses the child's stdout and rejects on a non-zero exit or unreadable output.
  - Create `tools/mcp/simulate.test.ts`. Test 6.3: `missRate` 0, `timingErrorMs` 0, 1 ghost, default rounds gives `escapeRate` 1. Test 6.4: the same settings for 2, 3 and 4 ghosts give `escapeRate` 1 each. Test 6.5: `missRate` 1 with 1 ghost gives `escapeRate` 0 and `avgTimeCaughtS` is a number. Test determinism: the same inputs twice give identical output in every field. Test a timeout: a small `timeoutMs` makes the call reject. Use a 60 s test timeout for the Simulation tests.
  - _Requirements: 1.7, 2.7, 2.8, 2.9, 2.10, 2.11, 6.3, 6.4, 6.5_

- [x] 4. Tool logic
  - Create `tools/mcp/tools.ts`. It exports `ghostRunSimulate`, `ghostRunBalanceReport`, `getGameSettings` and `setGameSetting`, plus the `ToolDeps` type with the injected `runSimulation`, `readSettingsFile` and `overrides`. The file imports no SDK, no zod and no `fs`.
  - Validate every input before any runner call. Check `ghosts` (integer 1 to 4), `rounds` (integer 1 to 1000, default 200), `skill` (an object), `skill.missRate` (finite, 0 to 1), `skill.timingErrorMs` (finite, 0 to 450) and `seed` (integer 0 to 4294967295, default 1). Each error names the field and its range and returns `isError: true`.
  - Copy the overrides before each runner call.
  - The balance report runs 12 rows in this order: ghosts 1 to 4, and within each, perfect (missRate 0), good (0.10) and casual (0.25), all with `timingErrorMs` 0. Rows run one at a time. The first failing row ends the report with an error that names the row. On success it returns a plain-text table with a header and 12 rows.
  - `get_game_settings` lists the numeric settings of `games/ghost-run/constants.ts`. An overridden setting shows the override value and the file value. Each Spirit Board line is marked `(read-only)`.
  - `set_game_setting` checks in this order: the whitelist, then the type, then the range, then the old-value read, then the store. A refusal stores nothing.
  - Create `tools/mcp/tools.test.ts` with a fake runner and a fake `readSettingsFile`. Cover these cases:
    - validation errors for each field, with the runner called 0 times
    - defaults for `rounds` (200) and `seed` (1), and seed pass-through
    - the 12 runner calls in order for the balance report
    - the table shape, with `-` for a null `avgTimeCaughtS`
    - the settings output with override and read-only markers
    - old and new values from `set_game_setting`
    - range ends 0.1 and 1 accepted, and 0.05 and 1.01 refused
    - non-numeric values refused
    - `RNG_MULTIPLIER`, `MAX_GHOSTS`, `FLICK_FLASH_MS`, `CANDLE_START_MS` and `NOPE` refused, with the overrides empty after each call
    - the snapshot test: the runner receives a copy of the overrides, and a `set_game_setting` call made while the runner promise is pending does not change what the runner received
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.10, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.4, 4.5, 4.6, 4.7, 4.9, 6.6, 6.7_

- [x] 5. MCP server and smoke test
  - Create `tools/mcp/server.ts`. It creates an `McpServer` named `seance-kit`. It registers the four Tools with `z.unknown()` inputs and `.describe()` text that gives each type and range. It connects a `StdioServerTransport`. The overrides map starts empty. `readSettingsFile` reads `games/<game>/constants.ts` as text. The server writes nothing to stdout except protocol messages, and it logs nothing.
  - Create `tools/mcp/server.test.ts`. First check that `node --version` starts with `v25.`. Then start `node tools/mcp/server.ts` with `StdioClientTransport`, with the working directory set to the workspace root. Check that `tools/list` returns exactly the four Tool names and not `phantoms_join_room`. Call `ghost_run_simulate` twice with `ghosts` 2, `rounds` 20, `skill` `{missRate: 0.1, timingErrorMs: 50}` and `seed` 42, and check that both results have identical text. Call `get_game_settings` and check that no "override" marker appears. Use a 60 s test timeout.
  - _Requirements: 1.1, 1.2, 1.3, 1.6, 1.7, 4.10, 6.1, 6.2_

- [x] 6. Kiro wiring and docs
  - [x] 6.1 Create the Kiro MCP config
    - Create `.kiro/settings/mcp.json`. It defines `seance-kit` with command `node`, args `["tools/mcp/server.ts"]` and cwd `"."`. It defines `playwright` with command `npx` and args `["-y", "@playwright/mcp@0.0.86"]`. The file is new, so no existing entry is kept.
    - _Requirements: 5.1, 5.2, 5.3_

  - [x] 6.2 Check the Kiro server list
    - Run `kiro-cli mcp list` from the workspace root. The output must show `seance-kit` and `playwright`. If it does not, stop and report the full output in the final message. Do not change the config to hide the problem.
    - _Requirements: 5.4_

  - [x] 6.3 Add the README section
    - In `README.md`, add a section titled "Kiro MCP tools". It names each of the four Tools (`ghost_run_simulate`, `ghost_run_balance_report`, `get_game_settings`, `set_game_setting`) in one sentence each.
    - _Requirements: 5.5_

  - [x] 6.4 Update the steering files
    - In `.kiro/steering/tech.md`, add one line that names the MCP server in `tools/mcp/` and says that `@modelcontextprotocol/sdk` is the allowed new dependency. Note that zod is its required peer.
    - In `.kiro/steering/structure.md`, add `tools/mcp/` to the layout.
    - _Requirements: 5.6, 5.7_

  - [ ]* 6.5 Write the layout check
    - Create `tools/mcp/layout.test.ts`. Check that the files listed in `design.md` exist. Check that no `package.json` or lockfile exists under `tools/mcp/`. Check that the root `package.json` pins `@modelcontextprotocol/sdk` and `zod` with no `^` or `~`. Check that the `tsconfig.json` include list contains `"tools"`. Check that no `writeFile`, `appendFile`, `mkdir`, `rm`, `unlink` or `rename` call appears in `tools/mcp/` source outside test files.
    - This check is not a safety test. It only catches simple file layout drift.
    - _Requirements: 1.1, 1.4, 1.5, 1.7, 1.8, 1.9_

  - [ ]* 6.6 Write the Kiro wiring check
    - Create `tools/mcp/kiro-wiring.test.ts`. Check that `.kiro/settings/mcp.json` parses and has the two entries with the commands and args from task 6.1. Check that `README.md` has the "Kiro MCP tools" heading and names all four Tools. Check that the two steering files contain the lines from task 6.4.
    - This check is not a safety test. It only catches simple wiring drift.
    - _Requirements: 5.1, 5.2, 5.5, 5.6, 5.7_

- [x] 7. Checkpoint
  - Run `npx tsc --noEmit` from the workspace root. It must pass.
  - Run `npx vitest --run` from the workspace root. It must pass. Do not use watch mode.
  - _Requirements: all requirements (1.1 to 5.7 and 6.1 to 6.9)_

## Notes

- Tasks run in the order listed. Each task depends on the one before it.
- Tasks marked with `*` are optional. Requirements 1.4 and 1.9 are also checked by the install and type check in tasks 1 and 7. If task 6.5 is skipped, Requirements 1.5, 1.7 and 1.8 rely on review.
- Requirement 7 has no task. No code, Tool or test builds `phantoms_join_room`.
- All tests are example tests. No test is property-based.
- Tests that spawn a child process or run a Simulation use a 60 s test timeout.
- No file under `games/`, `kit/` or `tests/` changes. Task 3 imports `tests/helpers/ghost-run-fakes.ts` as it is.
- Requirements 6.8 and 6.9 are checked by review and by the checkpoint. No task checks them directly.
- Run tests with `npx vitest --run` only. Do not use watch mode.

## Decisions

- **Checkpoint is task 7.** It is the last task and runs the full type check and test suite.
- **Layout and Kiro wiring tests are optional.** Tasks 6.5 and 6.6 are marked optional, so Requirements 1.4, 1.5, 1.7 and 1.8 rely on review if they are skipped. Both tests are only drift checks, not safety tests.
- **Task 6 has sub-tasks.** Its sub-tasks carry the requirement references. The parent has no requirement line.
- **No `tasks.meta.json`.** Execution history is created when tasks run, so this plan does not write that file.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["6.2", "6.3", "6.4"] },
    { "id": 7, "tasks": ["6.5", "6.6"] },
    { "id": 8, "tasks": ["7"] }
  ]
}
```
