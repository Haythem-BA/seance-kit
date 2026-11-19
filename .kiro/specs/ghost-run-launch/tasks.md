# Implementation Plan: ghost-run-launch

## Overview

The plan has five build tasks, then a checkpoint. Each build task covers one of the five changes in `requirements.md`, in the order the design lists them: the picker card, the server redirects, the Spirit Board rule lines, the steering docs, and the whole-round outcome tests. The outcome tests come last because they need the one small Round_Host change (the optional `phantomJumps` dependency). Each build task leaves the repo compiling with its tests passing.

The design has no Correctness Properties section, so no property-based tests are added. Every criterion is covered by a fixed example test. No sub-tasks and no optional tasks are listed.

## Tasks

- [x] 1. Picker card and tests
  - In `clients/picker/games.ts`, change the Ghost Run entry (`id` "ghost-run") to status "live" and href "/ghost-run/". Keep `name`, `line`, `picture` and its position as the second entry.
  - Read `clients/picker/picker.ts` and check that it renders a live entry as an `<a class="card-live">` with that href. If it does not, fix `picker.ts` so it does, and say in the final report which change was needed. The design expects no change to `picker.ts`.
  - In `clients/picker/games.test.ts`, assert that the Ghost Run entry has status "live" and href "/ghost-run/". Remove any assertion that it is "coming-soon".
  - In `clients/picker/picker.test.ts`, add one test that renders the Ghost Run Live_Card and checks it is an `<a>` with href "/ghost-run/". Add one test that checks no Coming_Soon_Card is rendered for Ghost Run.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

- [x] 2. Server redirects and tests
  - In `server/static-files.ts`, add "/ghost-run" and "/ghost-run/phone" to `REDIRECTED_PATHS`. Do not change the redirect code, which already keeps the query string.
  - Update the comment above `REDIRECTED_PATHS` so it lists all five paths: "/phone", "/spirit-board", "/spirit-board/phone", "/ghost-run" and "/ghost-run/phone".
  - In `server/static-files.test.ts`, add one test for each of these:
    - 2.1: "/ghost-run" returns 301 with `Location` "/ghost-run/".
    - 2.2: "/ghost-run/phone" returns 301 with `Location` "/ghost-run/phone/".
    - 2.3: "/ghost-run?room=ABCD" returns a `Location` of "/ghost-run/?room=ABCD".
    - 2.5: "/ghost-run/" and "/ghost-run/phone/" return 200 and are not redirected.
  - Requirement 2.4 (the existing redirects) is covered by the existing tests. Do not change them.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 3. Spirit Board rule lines and test
  - Read the `.task` rule in the Spirit Board stylesheet and note its font family and font size. Copy those values; do not guess them.
  - In `games/spirit-board/screen/lobby-view.ts`, add three paragraphs with class `rule-line` to the left column. Place them after the task paragraph and before the QR card. The texts, in order, are:
    - "One of you reads the signs aloud."
    - "Another moves the pointer from what is said."
    - "Spell the ghost's name before the candle dies."
  - Give each rule line the colour `var(--c-gold)`, and the font family and font size copied from `.task`. Do not give any rule line the class `task`.
  - In `games/spirit-board/screen/lobby-view.test.ts`, add one test that checks the three lines: their text, their order, that they sit after the task paragraph and before the QR card, that they have class `rule-line`, and that none has class `task`. Do not edit the existing tests.
  - Run `git diff --stat -- games/spirit-board/rules/` and confirm no file under `games/spirit-board/rules/` changed.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. Steering docs
  - In `.kiro/steering/product.md`, replace the heading "## Game 2: The Possessed (short but complete)" with "## Game 2: Ghost Run". Rewrite the section body in this order:
    - a team of up to 4 ghosts runs in a row on a thread;
    - each player flicks the phone up to jump each obstacle in turn;
    - a missed jump snags the whole team;
    - a round lasts 60 s;
    - reaching the door is ESCAPED, and being caught by the Shroud is LOST.
  - Remove the bullets about a secretly possessed player and the "OPEN" list.
  - In `.kiro/steering/structure.md`, change the line `the-possessed/     same shape as spirit-board/` to `ghost-run/     same shape as spirit-board/`. In the "Game folder name" line, list `spirit-board` and `ghost-run` as the examples.
  - Run a case-insensitive search for "possessed" over `README.md` and `.kiro/steering/*.md`. If it finds a match, fix it. If it finds none, leave those files unchanged.
  - Do not modify anything under `.kiro/specs/`.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

- [x] 5. Whole-round outcome tests
  - Step (a): Create `tests/helpers/ghost-run-fakes.ts`. Move the fake link, fake clock, fake scheduler, seeded random source and Phantom factory out of `tests/ghost-run.test.ts` and export them. Add a `runRound` helper that runs ticks until the round has a result or `maxTicks` is reached, and returns the ticks, the messages, and the result. Update `tests/ghost-run.test.ts` to import these fakes. Its assertions must not change, and every existing test in it must still pass.
  - Step (b): In `games/ghost-run/host/round-host.ts`, add the optional `phantomJumps` dependency to `createRoundHost`. It defaults to the existing `schedulePhantomJumps`, so default behaviour does not change. This change is approved by the user.
  - Step (c): Seat one silent human in each outcome round. `start()` returns "ignored" when there are no human Phones (see `round-host.ts`, line 228 in `start()`), so a round with zero humans cannot start. The silent human joins and sends no jump input. The Phantoms fill the other seats. In the ESCAPED round, the silent human seat must jump on the same schedule as the Phantoms, so the seat does not snag the team. In the LOST round, no seat jumps.
  - Step (d): Create `tests/ghost-run-outcomes.test.ts` with these tests:
    - ESCAPED round: every Phantom and the human seat jump on time. The round ends within `MAX_TICKS` with exactly one `round-end` broadcast, and its `outcome` is "ESCAPED" (4.4, 4.6, 4.7).
    - LOST round: no Phantom jumps and the human seat does not jump. The round ends within `MAX_TICKS` with exactly one `round-end` broadcast, and its `outcome` is "LOST" (4.5, 4.6, 4.7).
    - In the LOST test, after `round-end`, call `playAgain()` and expect a `phase` broadcast with `ph` "lobby" (4.8).
    - Call `start()` again and expect "waiting" (Phantoms still joining). Expect a new `ghost-index` message to the human seat, and run the second round to an end. The total number of `round-end` broadcasts is then 2 (4.9).
    - Determinism: run each round twice with the same seed and check that the outcome and tick count match in both runs (4.10).
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10_

- [x] 6. Checkpoint
  - Run `npx tsc --noEmit` from the workspace root. It must exit with code 0.
  - Run `npx vitest --run` from the workspace root, in single-run mode. It must exit with code 0. Do not use watch mode.
  - Fix any failure, then run both commands again.
  - _Requirements: 5.8, 3.6, 3.7, 4.3_

## Notes

- Build tasks 1 to 5 list their requirements. The checkpoint (6) verifies requirement 5.8, plus 3.6, 3.7 and 4.3.
- No property-based tests are added, because the design has no Correctness Properties section.
- Tests are example tests only.
- The outcome tests use the fakes: a fake link, a fake clock, a fake scheduler and a seeded random source. They use no real timers, no sockets and no DOM.
- The picker and lobby tests use DOM, as the existing tests in those files already do.
- Run tests with `npx vitest --run` only. Do not use watch mode.

## Decisions

- **Five builds, then a checkpoint.** The tasks follow the five changes in `requirements.md`, in the design's order, then the checkpoint.
- **Zero-human start is refused, so each outcome round seats one silent human.** `round-host.ts` `start()` returns "ignored" when there are no human Phones. Requirement 4.1 says "no human Phone". This departs from that wording: each outcome round has one human Phone that joins and sends no jump input, and the Phantoms fill the other seats.
- **Human seat in the ESCAPED round jumps on the Phantom schedule.** If the silent seat stayed still, it would snag the team in the ESCAPED round. So in the ESCAPED round the human seat jumps on the same schedule as the Phantoms.
- **`phantomJumps` dependency approved.** The optional `phantomJumps` dependency on `createRoundHost` defaults to `schedulePhantomJumps`. The LOST test uses it to turn Phantom jumps off. The user has approved this, although it touches a file the requirements say stays unchanged.
- **README unchanged unless the search finds a match.** The design says `README.md` has no "possessed" text. Task 4 runs the search and changes the file only if it finds a match.
- **Fixture strings in `tests/imports.test.ts` unchanged.** Those `the-possessed` strings are test inputs, not docs, so they stay as they are.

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
