# Implementation Plan: ghost-run-players

## Overview

The plan has five build tasks, then a checkpoint. The build tasks follow the order in `design.md`: the Round_Host changes, the Screen wiring and frame, the Lobby_View, the whole-round count tests, and the reload unlock check. Each build task leaves the repo compiling with all tests passing. `requirements.md` and `design.md` are approved and are not changed by this plan.

The design has no Correctness Properties section, so no property-based tests are added. Every acceptance criterion is covered by a fixed example test. No sub-tasks and no optional tasks are listed.

## Tasks

- [x] 1. Round_Host phantoms option, ghost count, names and unlock
  - In `games/ghost-run/host/round-host.ts`, add `phantoms?: number | undefined` to `RoundHostDeps`. Only an integer from 1 to 3 is used. Any other value counts as 0.
  - Add `onStatus` to `HostLink`. Keep the existing `phantomJumps` dependency as it is.
  - In `start()`, count the connected human Phones, capped at 4. Return "ignored" only when there are no humans and the option is 0. Create `min(phantoms, 4 - humans)` Phantom seats. When that count is above 0, return "waiting". Otherwise deal at once.
  - In `deal()`, set `ghostCount` to the humans plus the Phantom seats, which is 1 to 4. Call `newRound(ghostCount, seed)` and send `ghost-index` with `seats: ghostCount` to each human.
  - Add `phantoms` (the option value, or 0 when absent) and `names` to `HostView`. In the lobby, `names` lists the human names in slot order. During a round, it lists one name per ghost, with "Phantom" for each Phantom seat. Own Phantoms never appear in `names`.
  - Unlock the room when the host is created and the link is ready, and again on each `onStatus` "ready" while in the lobby. `deal()` still locks the room.
  - In `games/ghost-run/rules/step.test.ts`, add the clamp test: `newRound(0, seed)` gives 1 ghost, and `newRound(9, seed)` gives 4 ghosts.
  - In `tests/helpers/ghost-run-fakes.ts`, `createFakeLink` gets `onStatus`, which returns a no-op cancel.
  - In `games/ghost-run/host/round-host.test.ts`, `makeEnv` takes the option, and its fake link gets `onStatus`. Tests that need Phantoms pass the option, and their assertions do not change. Add the new tests from the design's Testing Strategy for Requirements 1.1 to 1.4, the names in 1.7, 3.3 to 3.6, and 5.1, 5.2 and 5.6.
  - In `tests/ghost-run.test.ts`, the host gets `phantoms: 3`. In `tests/ghost-run-outcomes.test.ts`, `createEnv` gets `phantoms: 3`. No assertion in either file changes.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.3, 3.4, 3.5, 3.6, 3.7, 5.1, 5.2, 5.3, 5.6_

- [x] 2. Screen wiring, phantoms parameter and frame
  - Create `games/ghost-run/screen/phantoms-param.ts`. It exports `phantomsOption(search)`, which returns the integer 1 to 3 for a valid `phantoms` value and `undefined` otherwise.
  - Create `games/ghost-run/screen/phantoms-param.test.ts`. Test the valid values 1, 2 and 3. Test the invalid values 0, 4, `x`, an empty value, `2.0`, and a missing key.
  - In `games/ghost-run/screen.ts`, pass `phantoms: phantomsOption(win.location.search)` to `createRoundHost`. Set `ghostNameList` from `v.names`. Remove `seatNames` and the `ghostNames` import. Call `lobby.update(v, v.names)` for now. Task 3 removes the second argument.
  - In `games/ghost-run/screen/frame.ts`, remove `ghostNames`. `lobbyStatusText` takes `phantoms`. Start is enabled when there is a human or when `phantoms` is above 0.
  - In `games/ghost-run/screen/lobby-view.ts`, add `phantoms` to `LobbyViewState`. In `lobby-view.test.ts`, add `phantoms: 0` to the fixture so that `tsc` passes. Leave the other lobby-view changes to task 3.
  - In `games/ghost-run/screen/frame.test.ts`, remove the `ghostNames` block. Add `lobbyStatusText` cases: Start is enabled with no human and `phantoms: 3`; Start is disabled with no human and `phantoms: 0`; Start is enabled with a human; and no notice text mentions Phantoms when `phantoms` is 0.
  - _Requirements: 1.6, 1.7, 3.1, 3.2, 4.5, 4.6, 4.8, 4.9_

- [x] 3. Lobby_View hint, seat labels and update signature
  - In `games/ghost-run/screen/lobby-view.ts`, set the Lobby_Hint to the fixed text "1-4 players. Play solo to practise." Remove the text "Empty seats run as Phantoms · Press Start".
  - Draw the seat row with 4 seats. Seat `k` below `humans` is solid and shows `names[k]` from the view. Seats from `humans` up to `humans + min(phantoms, 4 - humans)` are dashed and labelled "Phantom". Every other seat is dashed with no label.
  - Change `update(view)` so it takes `names` from the view. Remove the second argument, and update the call in `games/ghost-run/screen.ts` to match.
  - In `games/ghost-run/screen/lobby-view.test.ts`, add cases for: the hint with `phantoms` 0 and with `phantoms` 3; a seat row of 4 seats; no "Phantom" label when `phantoms` is 0; "Phantom" labels on the right seats when `phantoms` is 2 and `humans` is 1; and the Start state. Set the fixture `names` to the human names only.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8_

- [x] 4. Whole-round count tests
  - Create `tests/ghost-run-counts.test.ts` with four whole-round tests, one each for 1, 2, 3 and 4 humans. Use no Phantoms option.
  - Each test uses the fakes in `tests/helpers/ghost-run-fakes.ts`: a fake link, a fake clock, a fake scheduler and a seeded random source. The test uses no real timers, sockets or DOM.
  - Each human sends a jump input at the arrival time of each ghost for each obstacle, using the arrival-time function in `games/ghost-run/rules/`. Each jump input carries the next counter value.
  - Run the round with a limit of 10000 ticks. Assert that the round ends within that limit, that exactly one `round-end` is broadcast, and that its outcome is "ESCAPED".
  - Run `git diff --stat -- games/ghost-run/constants.ts` and confirm it prints nothing.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [ ] 5. Reload unlock check
  - Read `kit/lobby/lobby.ts` and use its exported pure functions: `emptyLobby`, `createRoom`, `lock`, `unlock` and `join`, plus the screen rejoin function that the file exports (look up its exact name there).
  - Create `tests/ghost-run-reload.test.ts`. Create a Room with a screen connection, then `lock` it. Rejoin with a new screen connection to simulate the reload, and check that a phone `join` into the locked Room is refused, using the result shape that `lobby.ts` returns.
  - Call `unlock` for the rejoined screen connection, and check that the same phone `join` is now accepted.
  - Pass random bytes to `createRoom` as `lobby.ts` requires. Use the byte count that the file's `RANDOM_BYTES` constant gives.
  - Run `git diff --stat` and confirm that no file under `kit/` or `server/` is listed.
  - _Requirements: 5.4, 5.5_

- [ ] 6. Checkpoint
  - Run `bash .kiro/hooks/check.sh` from the workspace root. It must pass.
  - Run `npx tsc --noEmit` from the workspace root. It must pass.
  - Run `npx vitest --run` from the workspace root. It must pass. Do not use watch mode.
  - _Requirements: all requirements (1.1 to 5.6), verified by the full run_

## Notes

- Each build task is written so that the repo compiles and its tests pass when the task ends.
- Tasks are listed in the order they must run. Each task depends on the one before it.
- Tests are fixed example tests. None are property-based.
- The count tests and the reload check use fakes and pure functions. They use no real timers, sockets or DOM.
- Run the tests with `npx vitest --run` only. Do not use watch mode.

## Decisions

- **Five builds, then a checkpoint.** Task 5 covers 5.4 and 5.5, which task 1 does not, so the reload check is its own build.
- **Requirements 1.6 and 1.7 are in task 2.** Both are screen wiring: the Screen draws the ghosts and names them from the view.
- **Frame and lobby status cases are split.** Requirements 4.5, 4.6 and 4.8 are covered in task 2 for `frame.ts` and in task 3 for the lobby. Both use `lobbyStatusText`.
- **The lobby update signature changes in task 3.** Task 2 keeps the two-argument call so that the repo compiles after task 2. Task 3 removes the second argument.
- **The reload check is a pure-function test.** It calls `kit/lobby/lobby.ts` directly, with no browser and no server process.
- **No tasks.meta.json is written.** That file holds execution history, and this spec has no history yet.
- **No property-based tests and no optional tasks.** The design has no Correctness Properties section.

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
