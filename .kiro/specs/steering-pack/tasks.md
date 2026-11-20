# Implementation Plan: steering-pack

## Overview

The plan has six writing tasks, one README task, and a checkpoint. Each steering file is written from the code. The author reads each source file before writing a fact from it (Requirement 3.4). Each library doc starts with two Context7 calls. The look doc has a Playwright check at 320 px and 390 px. `requirements.md` and `design.md` are approved and are not changed by this plan. The one exception is task 2.2, which records the Chrome check result in the Decisions list of `requirements.md`, as the design requires.

No task writes code. The steering files are docs, so no test is property-based (design, Testing Strategy). The checks in task 8 are reads and shell checks.

## Tasks

- [ ] 1. Write `controller-protocol.md`
  - Create `.kiro/steering/controller-protocol.md` with the front-matter from design section 1: `inclusion: fileMatch` and the four globs as a YAML list.
  - Write at most 60 lines, following the outline in design section 2.
  - Read `kit/sync/messages.ts`. List the 21 `MESSAGES` type names, grouped by `by` (phone 5, screen 9, client 1, server 6). Name the reject reasons and notice values from the type unions in the same file.
  - Read `server/relay.ts` and `kit/lobby/lobby.ts`. Describe the message flow and the room life cycle (create, lock, unlock, reuse on reload), citing each file.
  - State that the server sets the sender id (`inputRoute`). State that the Screen sends `private` to one Phone, and the server delivers it only to that Phone (`targetRoute`). Name its failures: `no-such-player`, `player-away` and `not-linked`. Follow the code here, not the wording of Requirement 4.3 (design Decisions).
  - Read `games/ghost-run/screen/phantoms-param.ts`. State that only the integers 1 to 3 count as `?phantoms=N`, and that other values are treated as absent.
  - Link to `realtime.md` for timing. Do not write any timing number or send rate.
  - _Requirements: 1.3, 2.1, 2.3, 2.4, 2.5, 3.1, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5_

- [ ] 2. Write `look-and-motion.md` and check the layout in Chrome
  - [ ] 2.1 Write the look doc
    - Create `.kiro/steering/look-and-motion.md` with the front-matter from design section 1: `inclusion: fileMatch` and the three globs as a YAML list.
    - Write at most 60 lines, following the outline in design section 3.
    - Read `games/spirit-board/constants.ts` and `games/spirit-board/look/flash-guard.ts`. State the flash rule: a span of 1000 ms holds at most 3 Flash_Cycles and Red_Flash_Cycles, and a change counts when Relative_Luminance changes by 0.1 or more. Name `games/spirit-board/look/flash-guard.test.ts`.
    - Read `games/ghost-run/look/motion.ts` and `games/ghost-run/look/flash.ts`. State the snag flash timing: rise, fall and cooldown. Name `games/ghost-run/look/flash.test.ts`.
    - Read `games/ghost-run/phone/constants.ts` and `games/ghost-run/phone/flash-limiter.ts`. State the phone limit: at most 3 flashes in any 1000 ms window. Name `games/ghost-run/phone/flash-limiter.test.ts`.
    - State that each game has its own look folder: `games/spirit-board/look/` and `games/ghost-run/look/`.
    - Name `games/spirit-board/theme.ts` (`THEME.colours`) and `games/ghost-run/theme.ts` (`PALETTE`, `SEAT_COLOURS`, `SHROUD`) as the colour sources. Name the two `motion.ts` files as the motion sources. Do not state any colour or motion value in the doc.
    - Read `games/ghost-run/look/phone-style.ts` and `games/ghost-run/phone/constants.ts`. State the 390 px maximum only. Do not state a 320 px lower bound (design Decisions).
    - Read `games/spirit-board/look/look.ts` (`PHONE_CSS`). Search `clients/`, `games/` and `kit/` for `@media`. State that the Spirit Board phone page uses a fluid width with 16 px page padding and has no width breakpoint.
    - Do not write the Chrome result into the doc. That result goes in task 2.2.
    - _Requirements: 1.4, 2.1, 2.3, 2.4, 2.5, 3.2, 3.3, 3.4, 3.5, 5.1, 5.2, 5.3, 5.4, 5.5_

  - [ ] 2.2 Check the phone layout in Chrome
    - Confirm the dev server is reachable at `localhost:5173`. The user starts it with `npm run dev`. Kiro does not start it.
    - If the server is not reachable, write "not run: dev server not reachable" in the Chrome check bullet and report this in the final message. Do not start the server.
    - If it is reachable, open `localhost:5173/ghost-run/phone/` with `tool::playwright::browser_navigate`. Set the width to 320 px with `tool::playwright::browser_resize`. Take a screenshot with `tool::playwright::browser_take_screenshot` and read the console with `tool::playwright::browser_console_messages`. Repeat at 390 px.
    - Write the result for both widths under the "Chrome check" bullet in the Decisions list of `.kiro/specs/steering-pack/requirements.md`. Record what was seen and any console errors.
    - The result does not change the range in the look doc. The doc states the 390 px maximum only.
    - _Requirements: 5.6_

- [ ] 3. Write `mcp-usage.md`
  - Create `.kiro/steering/mcp-usage.md` with the front-matter from design section 1: `inclusion: always` and no globs.
  - Write at most 60 lines, following the outline in design section 4.
  - Read `.kiro/settings/mcp.json`. Name the three servers (`context7`, `seance-kit`, `playwright`) with their pinned versions. State the `seance-kit` entry as the file has it, with no `cwd` key.
  - Read `tools/mcp/server.ts`. Name the four `registerTool` names: `ghost_run_simulate`, `ghost_run_balance_report`, `get_game_settings` and `set_game_setting`.
  - State that Kiro calls the Simulate_Tool or the Balance_Tool before it states any balance number.
  - Read the "Kiro MCP tools" section of `README.md`. State that the settings tools change values in memory only, that a change resets when the server restarts, and that no tool writes a file. State that the server needs Node 25.
  - State that Kiro calls `tool::context7::query-docs` before it uses a library API it is not sure of.
  - State that Kiro uses `tool::playwright::browser_take_screenshot` and `tool::playwright::browser_console_messages` on pages at `localhost:5173`.
  - _Requirements: 1.5, 2.1, 2.3, 2.4, 6.1, 6.2, 6.3, 6.4_

- [ ] 4. Write `lib-vite.md`
  - Make the Context7 calls first (Requirement 6.5). Call `tool::context7::resolve-library-id` with `vite` and record the library ID. Then call `tool::context7::query-docs` with that ID and these topics from design section 5: `defineConfig`, `root`, `build.outDir`, `build.emptyOutDir`, `build.rolldownOptions.input`, `server.host`, `server.allowedHosts`, `server.proxy` with `ws: true`, and plugin `configureServer`.
  - Do not write any line of the doc until both calls have returned.
  - Create `.kiro/steering/lib-vite.md` with the front-matter: `inclusion: fileMatch` and the globs `vite.config.*` and `clients/**/*.ts`.
  - Write at most 40 lines. State version `vite` 8.3.8 from the root `package.json`.
  - Read `vite.config.ts`. List only the Vite APIs it uses, with its path. Name `clients/` as the Vite root.
  - State that the root dev server runs with `npm run dev` (from `package.json`), which the user runs. State that Kiro does not start it.
  - Add a "Context7 check" line with the library ID.
  - Write in your own words. Quote at most 30 consecutive words from any source.
  - _Requirements: 1.6, 2.2, 2.3, 2.4, 6.5, 6.6, 6.7, 6.8_

- [ ] 5. Write `lib-ws.md`
  - Make the Context7 calls first (Requirement 6.5). Call `tool::context7::resolve-library-id` with `ws` and record the library ID. Then call `tool::context7::query-docs` with that ID and these topics from design section 5: `WebSocketServer`, `WebSocket` on the client side, `on("message")`, `on("error")`, `on("close")`, `once("close")`, `ping(data, mask, cb)`, `terminate()` and the `RawData` type.
  - Do not write any line of the doc until both calls have returned.
  - Create `.kiro/steering/lib-ws.md` with the front-matter: `inclusion: fileMatch` and the globs `server/**/*.ts` and `kit/sync/**/*.ts`.
  - Write at most 40 lines. State version `ws` 8.23.0 from the root `package.json`.
  - Read `server/start-server.ts`, `tests/helpers/fake-screen.ts` and `tests/join.test.ts`. List only the ws APIs they use, with their paths. State that the repo handles `RawData` as an array or a buffer (`Array.isArray(data)` in `tests/helpers/fake-screen.ts`).
  - Read `tests/imports.test.ts`. State that `ws` is server-only, that `kit/` and `games/` never import it, and name that test.
  - Add a "Context7 check" line with the library ID.
  - Write in your own words. Quote at most 30 consecutive words from any source.
  - _Requirements: 1.7, 2.2, 2.3, 2.4, 6.5, 6.6, 6.7, 6.8_

- [ ] 6. Write `lib-vitest.md`
  - Make the Context7 calls first (Requirement 6.5). Call `tool::context7::resolve-library-id` with `vitest` and record the library ID. Then call `tool::context7::query-docs` with that ID and these topics from design section 5: `describe`, `it`, `expect`, `vi`, `beforeEach` and `afterEach` from `vitest`, `defineConfig` from `vitest/config`, `test.environment`, `test.passWithNoTests` and `test.exclude`.
  - Do not write any line of the doc until both calls have returned.
  - Create `.kiro/steering/lib-vitest.md` with the front-matter: `inclusion: fileMatch` and the glob `**/*.test.ts`.
  - Write at most 40 lines. State version `vitest` 5.1.0 from the root `package.json`.
  - Read `vitest.config.ts`, `clients/picker/picker.test.ts` and `server/start-server.test.ts`. List only the Vitest APIs and config keys they use, with their paths. State the `// @vitest-environment happy-dom` file comment.
  - State the command `vitest --run`, and that automation does not use watch mode.
  - Cover `vitest` only. Do not state `fast-check` rules.
  - Add a "Context7 check" line with the library ID.
  - Write in your own words. Quote at most 30 consecutive words from any source.
  - _Requirements: 1.8, 2.2, 2.3, 2.4, 6.5, 6.6, 6.7, 6.8_

- [ ] 7. Add the "Steering" section to `README.md`
  - Add an H2 titled "Steering" at the end of `README.md`.
  - Add one line for each of the six Steering_Files, in this order: `controller-protocol.md`, `look-and-motion.md`, `mcp-usage.md`, `lib-vite.md`, `lib-ws.md`, `lib-vitest.md`. Each line names the file in backticks and states its topic in one sentence.
  - _Requirements: 1.9_

- [ ] 8. Checkpoint - Ensure all checks pass, ask the user if questions arise.
  - Read the first 12 lines of each file. Confirm each starts with `---`, and that `inclusion` and the globs match Requirement 1.
  - Run `wc -l` on each file. The three main docs must be at most 60 lines. The three library docs must be at most 40 lines.
  - Run `grep -n -i -E "robust|seamless|leverage" .kiro/steering/*.md` and confirm there is no match.
  - Check each word in `.kiro/trademarks.txt` against the new files and confirm there is no match.
  - For each path written in a steering file, run `test -e` and confirm the path exists.
  - Confirm the controller doc lists 21 names that match the `MESSAGES` keys in `kit/sync/messages.ts`.
  - Confirm the controller doc has no "30 Hz", "ms" or send-rate number, and that it links `realtime.md`.
  - Confirm each library doc's version matches the root `package.json` and that each has a "Context7 check" line.
  - Read each file once in full and compare each fact with its source.
  - Confirm the README "Steering" section lists six files.
  - _Requirements: 1.1, 1.2, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 6.6, 6.7_

## Notes

- Tasks run in the order of the dependency graph. Tasks 1, 2.1, 3, 4, 5 and 6 write different files and can run in parallel.
- Task 2.2 needs the look doc from task 2.1 and the dev server. If the server is not running, the task records "not run" and does not block the other tasks.
- Requirement 4.3 is written for a Phone-to-Phone message. The code has no such message, so task 1 follows the code (Screen to one Phone).
- No task creates a test file. Requirement 1.1 and the checks in task 8 are reads and shell checks.
- Run any command with `--run` only, never in watch mode.

## Decisions

- **Checkpoint is task 8.** It runs all checks from the design's Testing Strategy after every doc is written.
- **Playwright check is sub-task 2.2.** It sits under the look doc task because Requirement 5.6 is part of the look doc.
- **Library docs run Context7 first.** Each library task makes its two Context7 calls before writing, as Requirement 6.5 requires.
- **Tasks are docs only.** Each task writes one steering file or the README list, as the design requires.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2.1", "3", "4", "5", "6"] },
    { "id": 1, "tasks": ["2.2", "7"] },
    { "id": 2, "tasks": ["8"] }
  ]
}
```
