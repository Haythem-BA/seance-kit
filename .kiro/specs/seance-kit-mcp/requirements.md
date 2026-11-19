# Requirements Document

## Introduction

This spec adds a Model Context Protocol (MCP) server for Kiro. The server lets Kiro run Ghost Run balance checks and read game settings without starting a browser or a room.

The server lives in `tools/mcp/`. It runs over stdio and Node 25 runs its `.ts` files directly. It has no build step.

The server wraps existing pure code. It does not change `games/` or `kit/`. No tool writes a file. The only setting change is an in-memory change that resets when the server restarts.

The spec also adds Kiro wiring for two MCP servers: `seance-kit` and the pinned Playwright MCP. It adds short docs in the README and the steering files.

Optional Requirement 7 (live Phantom phones in a running room) is skipped in this spec.

The checkpoint for this spec is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root.

## Glossary

- **MCP_Server**: The Node process in `tools/mcp/` that speaks MCP over stdio. It is named `seance-kit` in Kiro.
- **Tool**: A named MCP operation that the MCP_Server lists and runs. This spec defines four implemented Tools (`ghost_run_simulate`, `ghost_run_balance_report`, `get_game_settings`, `set_game_setting`) plus the optional `phantoms_join_room` in Requirement 7, which is not implemented in this spec.
- **Kiro**: The AI coding assistant that calls Tools through `.kiro/settings/mcp.json`.
- **Playwright_MCP**: The pinned `@playwright/mcp` package. Kiro runs it with `npx`. It is a Kiro setting, not a project dependency.
- **Simulation**: One run of N Ghost Run rounds in memory. It uses the fake link, fake clock and fake scheduler from `tests/helpers/ghost-run-fakes.ts`.
- **Round**: One Ghost Run round, created by `createRoundHost` in `games/ghost-run/host/round-host.ts`.
- **Ghost_Count**: The number of ghosts in a Round. It is an integer from 1 to 4.
- **Skill**: The input model for a Simulation. It has a `missRate` and a `timingErrorMs`.
- **Miss_Rate**: The chance that a ghost skips its jump for one obstacle. It is a number from 0 to 1.
- **Timing_Error_Ms**: The largest timing error, in milliseconds, of a jump. A jump lands at the ghost's arrival time plus a seeded random error in the range that includes minus Timing_Error_Ms and excludes plus Timing_Error_Ms.
- **Arrival_Time**: The time at which a ghost reaches an obstacle. The MCP_Server computes it with `arrivalTime` from `games/ghost-run/rules/wave.ts`, as `tests/ghost-run-counts.test.ts` does.
- **Seed**: An integer from 0 to 4294967295. Each Round in a Simulation uses the Seed plus its Round index.
- **Escape_Rate**: The share of Rounds that end with Outcome "ESCAPED", as a number from 0 to 1.
- **Finite_Number**: A JavaScript number that is not NaN and not Infinity.
- **Outcome**: The `outcome` field of a `round-end` message. It is either "ESCAPED" or "LOST".
- **Average_End_Gap**: The mean of the team gap at round end over all Rounds in a Simulation, in metres. The gap is the value the rules report at round end.
- **Average_Snags**: The mean number of snags per Round in a Simulation.
- **Average_Time_Caught**: The mean round time, in seconds, of the Rounds that end with Outcome "LOST". It is null when no Round is LOST.
- **Balance_Report**: The plain-text table that `ghost_run_balance_report` returns. It has one row for each Ghost_Count and skill pair.
- **Setting**: A named Ghost Run balance constant from `games/ghost-run/constants.ts`.
- **Balance_Whitelist**: The fixed list of eight Settings that `set_game_setting` may change. It is named in Requirement 4.
- **Setting_Overrides**: The in-memory map of changed Settings held by the MCP_Server process. It is empty when the process starts.
- **Spirit_Board_Settings**: The Spirit Board constants read from `games/spirit-board/constants.ts`. The MCP_Server reads them and never changes them.
- **Phantom**: A fake phone that runs inside the Round_Host. It sends and receives messages like a real phone.
- **Phone**: A player's controller. A Phone joins a room with a code.
- **Screen**: The big shared display.
- **Round_Host**: The object returned by `createRoundHost`. It runs a Round on the Screen.

## Requirements

### Requirement 1: Server and boundaries

**User Story:** As a developer, I want a small MCP server in its own folder, so that Kiro can call Ghost Run tools without changing the game code.

#### Acceptance Criteria

1. THE MCP_Server SHALL reside in the `tools/mcp/` folder of the workspace.
2. WHEN the MCP_Server starts, THE MCP_Server SHALL serve MCP over stdio and SHALL answer a `tools/list` request.
3. WHEN a client sends a `tools/list` request, THE MCP_Server SHALL list every Tool that is implemented in this spec, and SHALL list no other Tool.
4. THE MCP_Server SHALL depend only on `@modelcontextprotocol/sdk` and, only if the SDK requires it, `zod`, and THE root `package.json` SHALL list each of them pinned to an exact version with no range prefix, and no `package.json` SHALL be created inside `tools/mcp/`.
5. THE root `package-lock.json` SHALL be committed to the repository, and no lockfile SHALL be created inside `tools/mcp/`.
6. THE MCP_Server SHALL run its `.ts` files directly with Node 25 type stripping, and SHALL NOT require a build step.
7. WHEN any Tool runs, THE MCP_Server SHALL NOT create, modify or delete any file on disk.
8. THE change for this spec SHALL NOT modify any file under `games/` or `kit/`.
9. THE root `tsconfig.json` SHALL include `tools` in its `include` list, so that `npx tsc --noEmit` type-checks the MCP_Server code.

### Requirement 2: Ghost Run simulation tool

**User Story:** As a developer, I want to simulate many Ghost Run rounds for a team and a skill level, so that I can see how the balance behaves before I change it.

#### Acceptance Criteria

1. WHEN `ghost_run_simulate` is called, THE MCP_Server SHALL accept the inputs `ghosts`, `rounds`, `skill` (with fields `missRate` and `timingErrorMs`) and `seed`.
2. IF `ghosts` is not an integer from 1 to 4 inclusive, THEN THE `ghost_run_simulate` Tool SHALL return an error indicating `ghosts` and the allowed range 1 to 4, and SHALL run no Round.
3. IF `rounds` is not an integer from 1 to 1000 inclusive, THEN THE `ghost_run_simulate` Tool SHALL return an error indicating `rounds` and the allowed range 1 to 1000, and SHALL run no Round.
4. IF `rounds` is omitted, THEN THE `ghost_run_simulate` Tool SHALL run 200 Rounds.
5. IF `skill.missRate` is not a Finite_Number from 0 to 1 inclusive, OR `skill.timingErrorMs` is not a Finite_Number from 0 to 450 inclusive, THEN THE `ghost_run_simulate` Tool SHALL return an error indicating the invalid field and its allowed range, and SHALL run no Round.
6. IF `seed` is not an integer from 0 to 4294967295 inclusive, THEN THE `ghost_run_simulate` Tool SHALL return an error indicating `seed` and the allowed range 0 to 4294967295, and SHALL run no Round.
7. WHEN a ghost is due to jump at an obstacle and the seeded random draw for that jump, a value from 0 inclusive to 1 exclusive, is below Miss_Rate, THE Simulation SHALL skip that ghost's jump for that obstacle.
8. WHEN a ghost is due to jump at an obstacle and the seeded random draw for that jump is at or above Miss_Rate, THE Simulation SHALL send that ghost's jump at its Arrival_Time plus a seeded random error, drawn from a second seeded random draw, in milliseconds from minus Timing_Error_Ms inclusive to plus Timing_Error_Ms exclusive.
9. WHEN a Simulation runs, THE Simulation SHALL play each of the `rounds` Rounds through `createRoundHost` with the fake link, fake clock, fake scheduler and seeded random source from `tests/helpers/ghost-run-fakes.ts`, with the seeded random source seeded from `seed`, and SHALL create no real timer, socket or DOM object.
10. WHEN a Simulation completes, THE `ghost_run_simulate` Tool SHALL return Escape_Rate, Average_End_Gap, Average_Snags and Average_Time_Caught as numbers, where Escape_Rate is the share of Rounds that end ESCAPED, from 0 to 1, Average_Time_Caught is averaged over the Rounds that end LOST, and Average_End_Gap and Average_Snags are each averaged over all Rounds.
11. WHEN the same `ghosts`, `rounds`, `skill` and `seed` are given twice, THE `ghost_run_simulate` Tool SHALL return output that is identical in every field both times.

### Requirement 3: Ghost Run balance report tool

**User Story:** As a developer, I want one table that covers every team size and skill level, so that I can compare balance at a glance.

#### Acceptance Criteria

1. WHEN `ghost_run_balance_report` is called, THE `ghost_run_balance_report` Tool SHALL run a Simulation for each Ghost_Count of 1, 2, 3 and 4 crossed with each skill named perfect, good and casual.
2. THE `ghost_run_balance_report` Tool SHALL use the Miss_Rate 0 for perfect, 0.10 for good and 0.25 for casual, and SHALL use a Timing_Error_Ms of 0 for each of them.
3. WHEN `ghost_run_balance_report` is called with a `seed` input, THE `ghost_run_balance_report` Tool SHALL use that Seed, and WHERE no `seed` is given, THE `ghost_run_balance_report` Tool SHALL use the Seed 1.
4. WHEN a Simulation for a row completes, THE `ghost_run_balance_report` Tool SHALL include one row with the Ghost_Count, skill name, Escape_Rate, Average_End_Gap, Average_Snags and Average_Time_Caught.
5. THE `ghost_run_balance_report` Tool SHALL return the Balance_Report as plain text with one header line and one line per row, with 12 rows in total.

### Requirement 4: Game settings tools

**User Story:** As a developer, I want to read the game settings and change a few balance numbers in memory, so that I can test a balance idea without editing files.

#### Acceptance Criteria

1. WHEN `get_game_settings` is called, THE `get_game_settings` Tool SHALL return every Ghost Run constant defined in `games/ghost-run/constants.ts`, each with its name and current value. For a Setting that has a Setting_Overrides value, the returned value SHALL be the override, not the value in `constants.ts`.
2. WHEN `get_game_settings` is called, THE `get_game_settings` Tool SHALL return the Spirit_Board_Settings with their current values, each marked as read-only.
3. THE Balance_Whitelist SHALL contain exactly these eight Settings, with inclusive ranges: `JUMP_WINDOW_S` from 0.1 to 1.0 seconds, `GHOST_SPACING_S` from 0.1 to 1.0 seconds, `BASE_SPEED_MPS` from 1 to 30 metres per second, `SNAG_SLOW_S` from 0 to 5 seconds, `SNAG_SPEED_FACTOR` from 0.1 to 1.0, `START_GAP_M` from 1 to 40 metres, `SNAG_GAP_M` from -10 to 0 metres, and `CLEAN_PASS_GAP_M` from 0 to 5 metres.
4. WHEN `set_game_setting` is called with a name on the Balance_Whitelist and a Finite_Number inside that Setting's inclusive range, THE `set_game_setting` Tool SHALL store that exact number in Setting_Overrides and SHALL return both the old value and the new value. The old value is the value in effect before the call, either the Setting_Overrides value or the value in `constants.ts`.
5. IF `set_game_setting` is called with a name that is not on the Balance_Whitelist, THEN THE `set_game_setting` Tool SHALL refuse the change, SHALL return an error message that names the Setting and states that changing it is not allowed, and SHALL store nothing. This rule covers `RNG_MULTIPLIER`, `RNG_INCREMENT`, `RNG_RANGE`, `MAX_GHOSTS`, `MIN_GHOSTS`, `FLICK_FLASH_MS`, every Spirit_Board_Settings name, and every other constant not on the Balance_Whitelist.
6. IF `set_game_setting` is called with a Finite_Number less than the lower bound or greater than the upper bound of the named Balance_Whitelist Setting, THEN THE `set_game_setting` Tool SHALL refuse the change, SHALL return an error message that names the Setting and its allowed range, and SHALL store nothing.
7. IF `set_game_setting` is called with a value that is not a Finite_Number (including NaN, Infinity, and any non-numeric value), THEN THE `set_game_setting` Tool SHALL refuse the change, SHALL return an error message that names the Setting and its allowed range, and SHALL store nothing.
8. WHILE the MCP_Server process runs, WHEN a Simulation starts after a successful `set_game_setting` call, THE Simulation SHALL use the Setting_Overrides value for each overridden Setting.
9. WHILE a Simulation is running, THE Simulation SHALL keep the values it started with, so a `set_game_setting` call made during that Simulation does not change it.
10. WHEN the MCP_Server process restarts, THE MCP_Server SHALL start with no Setting_Overrides, so `get_game_settings` returns the values in `games/ghost-run/constants.ts`.
11. THE `set_game_setting` Tool SHALL NOT write to any file, including `games/ghost-run/constants.ts`.

### Requirement 5: Kiro wiring and documentation

**User Story:** As a developer, I want Kiro to start both MCP servers from the project config, so that the tools work with no manual setup.

#### Acceptance Criteria

1. THE file `.kiro/settings/mcp.json` SHALL define a server named `seance-kit` that starts the MCP_Server with Node 25.
2. THE file `.kiro/settings/mcp.json` SHALL define a server named `playwright` that runs `@playwright/mcp` at one exact pinned version with `npx`.
3. WHEN a developer edits `.kiro/settings/mcp.json`, THE edit SHALL add the two server entries and SHALL keep every existing entry in the file unchanged.
4. WHEN `kiro-cli mcp list` is run from the workspace root, THE output SHALL show both `seance-kit` and `playwright`.
5. THE README SHALL contain a section titled "Kiro MCP tools" that names each Tool in this spec and states what each Tool does in one sentence.
6. THE file `.kiro/steering/tech.md` SHALL contain one line that names the MCP_Server in `tools/mcp/` and states that `@modelcontextprotocol/sdk` is the allowed new dependency.
7. THE file `.kiro/steering/structure.md` SHALL list `tools/mcp/` in its layout.

### Requirement 6: Tests

**User Story:** As a developer, I want automated tests for the server, so that I can see the tools work before I rely on them.

#### Acceptance Criteria

1. THE test suite SHALL include a smoke test that starts the MCP_Server over stdio and checks that the `tools/list` response contains every Tool in this spec, with no Tool missing.
2. WHEN the smoke test runs, THE smoke test SHALL call `ghost_run_simulate` twice with the same fixed Seed and assert that both calls return identical output.
3. WHEN `ghost_run_simulate` runs with `missRate` 0, `timingErrorMs` 0 and 1 ghost, THE test SHALL assert that the Escape_Rate equals 1.
4. WHEN `ghost_run_simulate` runs with `missRate` 0 and `timingErrorMs` 0 for 2, 3 and 4 ghosts, THE test SHALL assert that the Escape_Rate equals 1 for each of those ghost counts.
5. WHEN `ghost_run_simulate` runs with `missRate` 1 and 1 ghost, THE test SHALL assert that the Escape_Rate equals 0 and that Average_Time_Caught is a number, so that every Round was LOST.
6. WHEN `set_game_setting` is called with `RNG_MULTIPLIER`, then `MAX_GHOSTS`, then `FLICK_FLASH_MS`, THE test SHALL assert that each call is refused and that Setting_Overrides is empty after each call.
7. WHEN `set_game_setting` is called with a name that is not a game setting, THE test SHALL assert that the call is refused.
8. THE test suite SHALL contain example tests only, and SHALL NOT contain property-based tests.
9. THE test files SHALL sit in `tools/mcp/` next to the code they test, or in a `tools/mcp/test/` folder, and `npx vitest --run` SHALL run them without watch mode.

### Requirement 7: Phantoms join a room (optional, skipped now)

**User Story:** As a developer, I want live bots to join a running room as phones, so that I can test a whole room from the tools.

#### Acceptance Criteria

1. WHERE this optional Requirement is implemented, WHEN `phantoms_join_room` is called with a room code and a count, THE `phantoms_join_room` Tool SHALL connect that many Phantoms to the room as phones.
2. THE current spec SHALL NOT implement `phantoms_join_room`, and SHALL NOT list it in `tools/list`.
3. WHERE this optional Requirement is implemented, THE protocol SHALL first send each Phantom its obstacle timing, because a phone gets no obstacle timing from the Round_Host today. This protocol work is a prerequisite and is not part of this spec.

## Decisions

- **Requirements-first workflow.** The user asked for `requirements.md` only. Design and tasks come in a later step.
- **Simulation uses the same arrival-time rule as the count tests.** Each jump is sent at `arrivalTime` from `games/ghost-run/rules/wave.ts`, the same rule that `tests/ghost-run-counts.test.ts` uses. The only added inputs are the miss draw and the timing error.
- **Seeded rounds.** Round `i` of a Simulation uses Seed plus `i`, so the output is repeatable and each Round differs.
- **Input limits.** `rounds` is capped at 1000 to keep a tool call short. `timingErrorMs` is capped at 450, the value of `JUMP_WINDOW_S`, because a larger error always misses.
- **Balance_Whitelist is eight Settings.** `JUMP_WINDOW_S`, `GHOST_SPACING_S`, `BASE_SPEED_MPS`, `SNAG_SLOW_S`, `SNAG_SPEED_FACTOR`, `START_GAP_M`, `SNAG_GAP_M`, and `CLEAN_PASS_GAP_M` are the timing, speed and gap numbers that change the difficulty. Flash, look, RNG, and structure constants are refused. `COURSE_JITTER_S`, `PHANTOM_ERROR_S`, `DOOR_SHOW_S`, `DOOR_LEAD_M`, `OBSTACLE_SPACING_S`, and the other constants are left off the list to keep the first version small. The next spec needs the three gap constants to tune balance, so they are on the list now. The list can grow in a later spec.
- **Setting_Overrides are in memory only.** `set_game_setting` never writes a file, and the overrides reset on server restart.
- **Open risk for design.** The `games/ghost-run/` rules may read `constants.ts` directly. If they do, the simulation needs a way to pass in overrides without changing `games/` code. The design phase must decide this.
- **Spirit Board settings are read only.** The MCP_Server returns them and no Tool changes them.
- **Phantoms_join_room is optional and deferred.** A phone gets no obstacle timing from the Round_Host, so the protocol needs new work first.
- **No property-based tests.** The brief asks for example tests only, and each criterion here is a deterministic example.
- **Playwright MCP is pinned.** It is a Kiro setting only, so it is not added to the project `package.json`.
- **Root package.json and lockfile.** The two dependencies and their lockfile live at the repository root, because `.kiro/steering/structure.md` says there is one `package.json` at the root. Nothing is added under `tools/mcp/` for packaging.
- **tsconfig includes tools.** The root `tsconfig.json` adds `tools` to its include list so the type check covers the MCP_Server.
- **Overrides reach the rules through a seam, not a `games/` edit.** The ghost-run rules import `games/ghost-run/constants.ts` directly (rules/step.ts, rules/wave.ts, rules/course.ts, rules/phantom.ts). A Simulation therefore needs a way to use Setting_Overrides without changing `games/` or `kit/`. The design phase must choose it. Requirement 4 assumes it exists.
