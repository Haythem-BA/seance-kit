# Implementation Plan: ghost-run-host

## Overview

The plan wires Ghost Run end to end in six top-level tasks, each with its own tests. Task 1 adds the game spec file, the host constants and the jump input. Task 2 adds the Phantom jump schedule. Task 3 adds the Round_Host, tested with a fake link. Task 4 adds the screen and phone stubs, the start scripts, the pages, the Vite inputs and the import test change. Task 5 adds the whole-game test with Phantoms. Task 6 is the checkpoint.

The rules in `games/ghost-run/rules/` and `games/ghost-run/constants.ts` come from ghost-run-rules and do not change here. Every test is an example-based Vitest test. The design has no Correctness Properties section, so no property-based tests are added. Each task runs after the one before it, because each task's files are used by the next.

## Tasks

- [x] 1. Game spec, host constants and jump input
  - Create `games/ghost-run/game.yaml` in the nested form from the design: `id: ghost-run`, `players` with min 1 and max 4, one role `ghost` with input `flick`, and one output `snag` for `ghost` with the values `sound` and `screen flash`.
  - Create `games/ghost-run/game-spec.test.ts`. It reads the file with a small line reader and checks the id, the player bounds, the single role and input, and that the only output is `snag` with exactly those two values.
  - Create `games/ghost-run/host/host-constants.ts` with `HOST_TICK_MS = 50`, `DT_S = 0.05`, `PHANTOM_JOIN_LIMIT_MS = 5000` and `SEATS = 4`. The file imports nothing.
  - Create `games/ghost-run/host/host-constants.test.ts`. It checks that `DT_S * 1000` equals `HOST_TICK_MS`, and that `SEATS` equals `MAX_GHOSTS` from `constants.ts`.
  - Create `games/ghost-run/host/jump-input.ts` with `validCounter`, `storeBaseline`, `startCounters` and `countJumps`, as in the design. Use `PlayerId` from `kit/sync/messages.ts`.
  - Create `games/ghost-run/host/jump-input.test.ts` with these examples: `validCounter` on `[3, 1]`, `[-1, 0]`, `[1.5, 0]`, `["3"]` and `[]`; a counter going from 5 to 8 gives three events with the same time and sets last to 8; a counter that does not rise gives no event and sets last; input in the lobby or ended phase stores the baseline and emits nothing; round start sets last to the baseline, or to 0 for a Phone with no baseline.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 3.2, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8_

- [x] 2. Phantom jump schedule
  - Create `games/ghost-run/host/phantom-jumps.ts` with `schedulePhantomJumps` and `takeDue`. Build each jump with `phantomJump` from `rules/phantom.ts`, so the timing rule is not repeated. Draw all random values in obstacle-major order, and sort the result by time with a stable sort.
  - Create `games/ghost-run/host/phantom-jumps.test.ts` with these examples: two Phantom ghosts on a four-obstacle course give 8 events, 4 per Phantom, sorted by time; a recording random source shows the draws come in obstacle order, then ascending ghost index; `takeDue` passes each event once across successive calls and never passes an event whose time is after `end`.
  - _Requirements: 5.1, 5.2, 5.3_

- [x] 3. Round_Host with a fake link
  - Create `games/ghost-run/host/round-host.ts` with `createRoundHost`, `phantomName` and the dependency and view types from the design. Implement Start, the Tick, `deal`, `failJoin`, the input handler, `playAgain` and `dispose`, following the design's steps. Call `step` once per Tick, and advance the Round_Clock only through `step`. Do not use the words `document` or `window` anywhere in the file, comments included.
  - Create `games/ghost-run/host/round-host.test.ts` with a fake link, a fake clock, a fake scheduler that the test calls by hand, and a fake Phantom factory. Include these examples: one human and a Start press gives three Phantom seats and a "waiting" result, and the round starts once every seat connects; Start with no human, or with the link not ready, sends nothing and creates no seat; with human Phones in slots 5 and 2, the slot 2 Phone is ghost 0 and the slot 5 Phone is ghost 1; Phantom names come from `phantomName(k)`; with the clock past the join limit and a Phantom not connected, the seats are kicked and closed, the phase stays lobby, and `joinFailed` is true until the next Start; with 5 human Phones, one of the extra Phones gets `watch`; a second Start while waiting is ignored; the first random draw of the round is the seed, and the round has 4 ghosts; with a fake clock that jumps 500 ms between two Ticks, the second Tick makes one `step` call with DT_S and the Round_Clock advances by 0.05; a Human_Ghost's snag goes only to that Phone, and a Phantom ghost gets none; `round-end` is broadcast once with the four Round_Result fields; a Phantom's input does not change the counters or the jump list; `playAgain` unlocks, broadcasts `{k:"phase", ph:"lobby"}` and removes the round's Phantoms; a send that returns "not sent" is not repeated, and the Round_State is the same as when the send succeeds.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.1, 3.3, 3.4, 3.7, 5.4, 6.1, 6.2, 6.3, 6.6_

- [ ] 4. Screen and phone stubs, start scripts, pages, Vite inputs and import test
  - Create `games/ghost-run/screen.ts` with `mountGhostRunScreen`. It builds the Round_Host with the deps from the design: `now` from `win.performance.now()`, `every` from `win.setInterval`, `random` from `Math.random`, and `newPhantom` as `new Phantom({ url: parts.wsUrl })`. This is the only place that imports `kit/phantoms`. It renders text and buttons only: the lobby shows the human Phone count, a Start button and the join-failed text; the playing view shows the Round_Clock to two decimals, `gap` and `distance` in metres, and no "Another run" button; the ended view shows the outcome, distance, clean waves and snags, and the "Another run" button. It creates no `<canvas>` and calls no canvas API.
  - Create `games/ghost-run/screen.test.ts` (happy-dom) with these examples: the lobby text shows the human count and updates when a Phone connects; the playing view has no "Another run" button; the ended view shows the outcome and the button.
  - Create `games/ghost-run/phone.ts` with `mountGhostRunPhone`. It starts the flick input with `mountFlickInput` using the `shake` grant, so nothing is sent before the "Touch to start" tap. It handles `ghost-index` (shows the index as text and a coloured box, with four distinct fixed colours), `snag` (calls `signal()` once and never a vibrate or haptic call), `watch`, `round-end` and `phase` with `ph` "lobby". It creates no `<canvas>`.
  - Create `games/ghost-run/phone.test.ts` (happy-dom) with these examples: `ghost-index` for indexes 0 to 3 shows the number and a box, and the four colours differ; `snag` calls `signal` once and does not call `navigator.vibrate`; `setInput` is not called before the mount, and is called with `[jump, modeCode]` after the input moves.
  - Create `clients/screen/ghost-run.ts` and `clients/phone/ghost-run.ts` as the start scripts in the design. They import only the stub files, and they import nothing from `kit/phantoms`.
  - Create `clients/ghost-run/index.html` (title "Ghost Run", `<div id="app">`, script `/screen/ghost-run.ts`) and `clients/ghost-run/phone/index.html` (title "Ghost Run – phone", script `/phone/ghost-run.ts`), following the spirit-board pages.
  - In `vite.config.ts`, add `ghostRun` and `ghostRunPhone` to `rolldownOptions.input`. Leave the existing entries unchanged. Do not change `server/`.
  - In `tests/imports.test.ts`, under `clients`, allow `games/ghost-run/screen.ts` only from `clients/screen/ghost-run.ts`, and `games/ghost-run/phone.ts` only from `clients/phone/ghost-run.ts`. Under `games`, add a `games/ghost-run` branch that allows `kit/lobby`, `kit/sync`, `kit/inputs`, `kit/outputs` and `kit/phantoms`, and does not allow `kit/look`. Keep the existing tests passing.
  - Do not change `clients/spirit-board/`, `clients/screen/spirit-board.ts`, `clients/phone/spirit-board.ts` or `clients/picker/`.
  - _Requirements: 2.1, 2.6, 3.5, 3.6, 6.4, 6.5, 6.7, 6.8, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [ ] 5. Whole-game test with Phantoms
  - Create `tests/ghost-run.test.ts`. Use a fake link that records `sendPrivate` and `broadcast` calls, and delivers `onInput` calls in memory. Use a fake clock that advances by HOST_TICK_MS per Tick, a fake scheduler the test drives, `createRng` from `rules/course.ts` seeded by the test, and a factory of fake Phantom seats that join the fake room. Start with one fake human in ghost seat 0 and three Phantoms in seats 1 to 3. The fake human sends an increasing Jump_Counter on each Tick.
  - In the same file, run Ticks until the result is set, and fail if it takes more than 10,000 Ticks. Check that the outcome is ESCAPED or LOST, that exactly one `ghost-index` was sent to the human, that every `snag` went only to the human, and that exactly one `round-end` was broadcast.
  - In the same file, add the whole-word scan: fail if any file in `games/ghost-run/host/` contains the word `document` or `window`. Scan `host/` only, as recorded in the Decisions.
  - _Requirements: 3.4, 6.1, 6.2, 6.3, 7.8, 7.9_

- [ ] 6. Checkpoint - Ensure all tests pass, do not ask questions.
  - Run `npx tsc --noEmit`, `npx vitest --run` and `npm run build`. Check that `dist/ghost-run/index.html` and `dist/ghost-run/phone/index.html` exist.
  - Run `git diff --quiet <base> -- clients/spirit-board clients/screen/spirit-board.ts clients/phone/spirit-board.ts clients/picker`, and `git diff --quiet <base> -- games/ghost-run/rules games/ghost-run/constants.ts`. Both must be empty. `<base>` is the commit that is HEAD when implementation starts.
  - _Requirements: 7.2, 7.7, 7.10_

## Notes

- Every top-level task has no sub-tasks, and no task is optional. All tests are example-based Vitest tests placed in the task they belong to.
- Each task references requirements for traceability. Requirement 2.1 is split: the Round_Host supplies the human count (task 3), and the screen shows it as text (task 4).
- Requirement 7.9 and Requirement 7.10 conflict, because the current `rules/` files contain the word `window`. This plan follows the design's resolution. See Decisions.
- Run tests with `vitest --run`. Do not use watch mode.

### Decisions

- **Six top-level tasks, no sub-tasks.** This follows the split given for this spec. Task 4 bundles the screen and phone stubs, the start scripts, pages, Vite inputs and import test change, because the user asked for them together. It is the largest task. If one Kiro run cannot finish it, split it at the file groups in task 4 before running it.
- **No property-based tests.** The design has no Correctness Properties section, so the workflow adds none.
- **Requirement 7.9 versus 7.10.** Requirement 7.9 bans the words `document` and `window` in `host/` and `rules/`. Requirement 7.10 freezes `rules/`, and the current `rules/` files contain `window` in a comment and in a test variable name. The plan follows design decision 20: the word scan covers `host/` only, and `rules/` stays frozen. This is not confirmed by the user. If 7.9 must cover `rules/`, the rules files need a later rename, and 7.10 must be amended.
- **Base commit for the checkpoint diffs.** The requirements name no base commit. The checkpoint uses the commit that is HEAD when implementation starts.
- **Sequential waves.** Each task builds on the files of the one before it, so the waves run one after another. Tasks 1 and 2 could run in parallel, but they are kept in sequence to avoid file conflicts.
- **Phantom factory location.** `createRoundHost` receives a factory, and `screen.ts` supplies it, so `clients/` never imports `kit/phantoms`.
- **Host text and no word scan in tests.** Test files in `host/` also avoid the words `document` and `window`, because the scan reads every file in `host/`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6"] }
  ]
}
```
