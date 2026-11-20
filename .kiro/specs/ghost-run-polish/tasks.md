# Implementation Plan: ghost-run-polish

## Overview

The plan changes two strings on the Screen of Ghost Run, then runs a checkpoint. Task 1 changes the Lobby_View tagline in `games/ghost-run/screen/lobby-view.ts`. Task 2 changes the first End_View Stat_Plate label in `games/ghost-run/screen/frame.ts` and updates the two tests that quote the old label. Task 3 is the checkpoint.

No property-based tests are used, because the requirements name fixed strings. No optional tasks are included. No dependency is added, and no new test file is created.

## Tasks

- [ ] 1. Lobby tagline text
  - In `games/ghost-run/screen/lobby-view.ts` line 147, change the text to `"Little ghosts. One thread. Run."`. Leave the font, line height and position (lines 146 to 149) unchanged
  - Run `vitest --run games/ghost-run` and confirm that no test changes result. No existing test checks the tagline, so no test is added
  - Search `games/ghost-run/` for `Four little ghosts` and confirm there is no match
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [ ] 2. End_View distance label
  - In `games/ghost-run/screen/frame.ts` line 186, change the first Stat_Plate label from `"run"` to `"m run"`. Keep the value as `String(Math.round(result.distance))`
  - In `games/ghost-run/screen/frame.test.ts` line 154, change the expectation from `{ value: "120", label: "run" }` to `{ value: "120", label: "m run" }`
  - In `games/ghost-run/screen/end-view.test.ts` line 49, change the expectation from `{ value: "42", label: "run" }` to `{ value: "42", label: "m run" }`
  - Run `vitest --run games/ghost-run/screen/frame.test.ts games/ghost-run/screen/end-view.test.ts games/ghost-run/phone.test.ts`. The phone test expects "42 m run" and must pass without a change
  - Run `tsc --noEmit`
  - Search `games/ghost-run/` for `label: "run"` and confirm there is no match
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [ ] 3. Checkpoint - ghost-run-polish complete
  - Run `vitest --run` and confirm all tests pass
  - Run `tsc --noEmit` and confirm no type errors
  - Confirm that both searches from tasks 1 and 2 return no match

## Notes

- None of the tasks is optional.
- Each task references specific requirements for traceability.
- `games/ghost-run/phone.ts` and the phone End view already show "m run", so they are not changed.
- The older specs in `.kiro/specs/ghost-run-screen/` still quote the old strings. They are not edited, because this spec applies where they differ.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] }
  ]
}
```
