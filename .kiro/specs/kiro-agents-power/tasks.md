# Implementation Plan: kiro-agents-power

## Overview

The plan has five top-level tasks. It creates the two agent configs in `.kiro/agents/`, the Power folder in `powers/seance-kit/`, the Vitest file that checks both, the README section, and a final checkpoint.

Task 1 creates each agent with `kiro-cli agent create`, then edits the file to the content in `design.md` sections 1 and 2. The edited JSON is the final content. `requirements.md` and `design.md` are not changed by this plan.

No task runs `kiro-cli powers install`, touches `~/.kiro/`, or runs a browser, Look_Checker, or Reviewer check. The install check (Requirement 3.5) is a manual step.

## Tasks

- [x] 1. Create the two agent configs
  - Run `kiro-cli agent create look-checker -d .kiro/agents` and `kiro-cli agent create reviewer -d .kiro/agents`. Run it with `EDITOR=true` in front, so no editor opens.
  - Edit `.kiro/agents/look-checker.json` to the content in `design.md` section 1. Set `model` to `claude-haiku-5.5`. Set `tools`, `allowedTools`, `toolsSettings.fs_write.allowedPaths`, `permissions.rules` and `resources` as the design gives them. Keep `fs_write` out of `allowedTools`, and keep `shell` out of the tool list.
  - Edit `.kiro/agents/reviewer.json` to the content in `design.md` section 2. Set `model` to `claude-haiku-5.5`. Set `tools` to `fs_read`, `grep`, `glob` and `shell`. Set `toolsSettings.shell.allowedCommands` to the four `git <cmd>.*` patterns. Keep `shell` out of `allowedTools`.
  - Do not add a `kiroUpgrade` block to either file.
  - Run `kiro-cli agent validate --path .kiro/agents/look-checker.json` and `kiro-cli agent validate --path .kiro/agents/reviewer.json`. Both must exit 0.
  - _Requirements: 1.1, 1.2, 1.3, 1.6, 1.7, 2.1, 2.2, 2.3, 2.4, 2.8_

- [x] 2. Create the Power folder
  - (Removed by the user, 2026-11-25: the Power added no value to this project, and its MCP server could not start from the installed copy, because the relative server path resolves from `~/.kiro/powers/installed/`. The `powers/` folder, its README lines and its tests were deleted. The MCP tools stay in `.kiro/settings/mcp.json`.)
  - Create `powers/seance-kit/plugin.json` with `name` `seance-kit`, `version` `1.0.0`, a one-line `description`, `author` with `name` set, `keywords` including `party game`, `phone controller` and `new game`, and `license` `AGPL-3.0`.
  - Create `powers/seance-kit/mcp.json` with the `$schema` `https://agent-plugins.org/schemas/1.0.0/mcp.schema.json` and one server `seance-kit`, `type` `stdio`, `command` `node`, and `args` `["tools/mcp/server.ts"]`.
  - Create `powers/seance-kit/steering/` and copy in the three files with `cp`: `.kiro/steering/new-game.md`, `.kiro/steering/controller-protocol.md` and `.kiro/steering/look-and-motion.md`. Use `cp` so the copies are byte-identical.
  - Do not add any `.ts` file to `powers/seance-kit/`. Do not copy any file from `games/`, `kit/` or `clients/`.
  - Do not run `kiro-cli powers install` and do not touch `~/.kiro/`.
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 3. Write the config tests
  - [x] 3.1 Write `tests/kiro-agents-power.test.ts` with the required example tests
    - (Changed by the user, 2026-11-25: the Power tests were deleted with the Power.)
    - Read the two agent files and the Power files with `readFileSync`, and parse the JSON with `JSON.parse`. The test must not call the CLI.
    - For each agent, assert non-empty `name`, `description`, `model` and `prompt`, and that `tools` is an array.
    - For the Look_Checker, assert that `tools` includes `fs_write`, that no tool is `shell`, and that `allowedTools` includes neither `fs_write` nor `shell`.
    - For the Reviewer, assert that `tools` does not include `fs_write`, that `toolsSettings.shell.allowedCommands` contains only the four read-only git patterns, and that `allowedTools` does not include `shell`.
    - For `plugin.json`, assert `name`, `version`, `description`, `author.name` and `keywords` as Requirement 3.1 states.
    - For `mcp.json`, assert the `$schema` `https://agent-plugins.org/schemas/1.0.0/mcp.schema.json` and that the server `seance-kit` has `command` `node` and `args` that include `tools/mcp/server.ts`.
    - For each of the three files in `powers/seance-kit/steering/`, assert that it equals its original in `.kiro/steering/` byte for byte.
    - Assert that no `.ts` file exists under `powers/seance-kit/`.
    - Use example tests only. Do not write property-based tests.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8_

  - [ ]* 3.2 Add an optional test for the Look_Checker write path
    - Assert that `toolsSettings.fs_write.allowedPaths` equals `[".kiro/reports/**"]`.
    - _Requirements: 1.6_

- [x] 4. Add the README section
  - (Changed by the user, 2026-11-25: the section is now "Kiro agents", with no Power line, install command or server path note.)
  - Add a section titled "Kiro agents and Power" directly after the "Kiro MCP tools" section in `README.md`.
  - Add one sentence each for the look-checker, the reviewer and the Power.
  - Add the install command `kiro-cli powers install ./powers/seance-kit`, to be run from the workspace root.
  - Add a note that the Power's MCP server path, `tools/mcp/server.ts`, resolves from the repo root.
  - Add a note that the two agents are project agents in `.kiro/agents/`, and that `kiro-cli agent list` shows them.
  - Write the Spirit Board name only as lowercase `spirit board`, and use no name from `.kiro/trademarks.txt`.
  - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [x] 5. Checkpoint - Ensure all tests pass, ask the user if questions arise.
  - Run `npx tsc --noEmit`, `npx vitest --run tests/kiro-agents-power.test.ts` and `bash .kiro/hooks/check.sh`. All three must pass.
  - If a check fails, fix the cause in the file that owns it, then run the failing check again.
  - Do not run proof runs. Do not install the Power.
  - _Requirements: 5.1, 4.1, 3.4_

## Notes

- Requirement 3.5 (the install check) is manual and out of scope for this plan. The user runs `kiro-cli powers install ./powers/seance-kit` from the workspace root.
- The browser checks and the model checks are manual and out of scope for this plan.
- The Look_Checker and Reviewer behaviour checks (write limit, shell limit, a real diff) are not in this plan.
- The tests read the agent files and the Power files. They never run the CLI.
- `design.md` lists corrections to `requirements.md`. This plan follows `design.md` for the file contents. `requirements.md` is not changed here.
- Tasks 1, 2 and 4 write different files, so they run in the same wave.

## Decisions

- **Agent files come from the CLI, then get edited.** The JSON is final after the edit, so `kiro-cli agent create` is only the starting file.
- **Power copies are made with `cp`.** That keeps the three steering copies byte-identical.
- **The optional test is marked `*`.** It goes beyond Requirement 5, so it can be skipped.
- **Install and proof runs are out of scope.** The user asked for this scope.
- **No clarifying questions.** The plan takes the simplest option at each step.
- **Task 3 has sub-tasks.** Task 3.1 holds the required tests and 3.2 holds the optional extra test. Only sub-tasks may carry `*`, so the optional test sits under task 3.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "4"] },
    { "id": 1, "tasks": ["3.1", "3.2"] },
    { "id": 2, "tasks": ["5"] }
  ]
}
```
