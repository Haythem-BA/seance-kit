# Implementation Plan: spirit-board-guides

## Overview

The plan adds the Guides_Setting in four top-level tasks, in the order the code depends on them: the Rules, then the Round_Host, then the Lobby row and `onStart`, then a checkpoint. Task 1.1 records golden values of the current deal and Pointer motion before any change, so the default of One can be checked against the old behaviour. Each task leaves the repo compiling with all tests green. The Phone code, the wire format, `kit/`, the server and `games/ghost-run/` do not change.

## Tasks

- [ ] 1. Rules: Guide_Holders, the Tilt_Average and Guides who leave
  - [x] 1.1 Record golden values of the current Rules
    - Before any change to `games/spirit-board/rules/rules.ts`, write literal expected values in `games/spirit-board/rules/rules.test.ts`: the Roles and the random draws of the deal for a Guide_Count of One over several seeds and both Seat_Modes, and the Pointer motion for a fixed tilt sequence
    - Record the values from the code as it is now. The new tests must pass before task 1.2 starts
    - _Requirements: 2.6, 3.5, 5.5_

  - [x] 1.2 Add the Guide fields and the deal with several Guides
    - In `games/spirit-board/rules/rules.ts`: add `GuideCount`, the RoundState fields `guides`, `unlinked` and `tilts`, and the cap and extra-Guide deal in `dealRoles` and `startRound`, as in the design section "rules.ts"
    - The count is `Math.min(guides, humans.length)`. Extra Guides come from the deal order of Human_Players, with no random draw
    - The golden tests of 1.1 must still pass without change
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

  - [x] 1.3 Add the Tilt_Average and the Guide changes
    - In `games/spirit-board/rules/rules.ts`: add `averageTilt`, `applyTilt`, `playersChanged`, `linkDown`, `rolesOf` and `guideAway`, as in the design section "rules.ts". `tilt` becomes the Tilt_Average of the Counted_Guides
    - `playersChanged` moves `holders.guide` to the first remaining entry of `guides` when the Player it points at leaves, and sets it to null when `guides` is empty
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.4, 4.5_

  - [x] 1.4 Add the Rules unit tests
    - In `games/spirit-board/rules/rules.test.ts`:
      - the average over three Counted_Guides (5.2)
      - a Guide who leaves, a Guide who is not connected, and a Guide who rejoins with the same Player_Id (5.3)
      - a tilt from a Player who is not a Guide is ignored (3.4)
      - the Guide that `holders.guide` points at leaves while others remain: `holders.guide` moves to the first remaining Guide, and the average covers the rest (4.1)
      - the last Guide leaves: `holders.guide` becomes null and the tilt is `[0, 0]` (4.4)
      - the golden checks of 1.1 for a Guide_Count of One (5.5)
      - the cap at the Human_Player count, and no Phantom in `guides` (5.4)
    - _Requirements: 3.4, 4.1, 4.4, 5.2, 5.3, 5.4, 5.5_

  - [ ]* 1.5 Add a sweep over human counts for the cap and the Phantom rule
    - In `games/spirit-board/rules/rules.test.ts`: loop over human counts, both Seat_Modes and several seeds, and check that `guides` has `min(GuideCount, humans)` entries and that no Phantom is in it
    - _Requirements: 2.1, 2.4, 5.4_

- [ ] 2. Round_Host: start with a count and send the Guide messages
  - [x] 2.1 Pass the Guides_Setting into start
    - In `games/spirit-board/host/round-host.ts`: `start(mode, guides = 1)`, with `guides` kept in the `waiting` record and the `deal` next to `mode` and `snapshot`, as in the design section "host/round-host.ts"
    - The count is capped at the Human_Player count in the snapshot of the Start_Press, and is not sent to any Phone
    - The default of 1 keeps `tsc` green until task 3.2 passes the value
    - _Requirements: 1.5, 2.1, 2.5_

  - [x] 2.2 Send the Guide Role and the Intensity_Notice to every Guide
    - In `games/spirit-board/host/round-host.ts`: the roles loop in `deal` covers the union of `holders` and `s.guides`; the Intensity_Notice goes to every Guide in `deal`, `tick` and `replyState`
    - The initial `notice` value does not change, and the wire types in `rules/wire.ts` do not change
    - _Requirements: 2.2, 2.4, 3.2_

  - [x] 2.3 Add the Round_Host tests
    - In `games/spirit-board/host/round-host.test.ts`, using the existing test clock and fake link:
      - a start with two Guides sends the Guide Role to two Players and the Intensity_Notice to both (2.2)
      - two tilts from two Guides move the Pointer by their average (3.1, 3.2)
      - a Guide who is removed through the Player list stops pulling the Pointer, and the other Guide's tilt still counts (4.1, 4.2)
    - _Requirements: 2.2, 3.1, 3.2, 4.1, 4.2_

  - [x] 2.4 Keep the existing flash tests unchanged
    - Run the existing flash tests under `games/spirit-board/look/` (for example `flash-guard.test.ts`) and the existing `round-host.test.ts` cases. They must pass without any edit to their code or expected values
    - _Requirements: 5.1, 5.6_

- [x] 3. Lobby: Guides_Option_Row and onStart
  - [x] 3.1 Add the Guides_Option_Row
    - In `games/spirit-board/screen/lobby-view.ts`: add a shared option-row builder that both the Seat_Mode row and the new Guides_Option_Row use. The Guides row sits in the Reserved_Row above the Seat_Mode row, with the choices One, Two and Three, and its selection starts at One
    - The row uses a new `showGuidesChoice` flag (`showGuidesChoice(humans)` in `screen-fx.ts`, true for 2 or more Human_Players, passed through `screen-frame.ts`) and `visibility: hidden` when it is off, so the layout does not move. It shows in the Lobby only
    - Add the `guideOptions` part to `LobbyViewParts` as in the design section "screen/lobby-view.ts and screen.ts"
    - Add `guides(): GuideCount` to `LobbyView`, returning the selected choice. The selection is not sent to any Phone (1.5)
    - Update `games/spirit-board/screen/lobby-view.test.ts` for the new row, its default, its visibility and `guides()` (1.1, 1.2, 1.3, 1.4, 1.5, 1.6)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 3.2 Export GUIDE_OPTIONS and pass the setting on start
    - In `games/spirit-board/screen.ts`: export `GUIDE_OPTIONS` with One, Two and Three, pass `guideOptions` to the lobby view, and change `onStart` to call `host.start(lobbyView.mode(), lobbyView.guides())`
    - `lobbyView.guides()` comes from task 3.1
    - If `games/spirit-board/screen.test.ts` covers `onStart`, update it for the new argument
    - _Requirements: 1.4, 1.5, 2.1_

  - [x] 3.3 Add the Lobby labels and disable Guides choices above the player count
    - In `games/spirit-board/screen.ts`: change the `GUIDE_OPTIONS` labels to "1 player", "2 players", "3 players" (replaces One, Two, Three from 3.1 and 3.2)
    - In `games/spirit-board/screen/lobby-view.ts`: wrap each row in a block. Guides block: label "Who moves the planchette?", the row, hint "More hands: they must tilt together.". Seat_Mode block: label "Fewer than 4 players?", the row (buttons unchanged). Hide with `visibility: hidden` on the block. Remove the fixed height of `reserved` so the labels fit. Use `--f-body` and Theme colours (see `look/look.ts`), small text, no new effect
    - Add `humans: number` to `DomFrame.lobby` in `screen-frame.ts`. In `update`, disable each Guides button whose count is higher than `humans`, and when the selected count is higher, select the highest enabled one. Use the existing `button:disabled` look
    - Update `games/spirit-board/screen/lobby-view.test.ts` (and `screen-frame` tests if they list the lobby fields) for the labels, hint, disabled buttons and the fall-back (1.7, 1.8, 1.9)
    - _Requirements: 1.7, 1.8, 1.9_

  - Manual step, not a task checkbox: start the dev server yourself and check the Guides_Option_Row by hand at `localhost:5173` in Chrome. The user runs this check. Kiro does not start the server.

- [x] 4. Checkpoint - Guides setting
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Run `git diff 78cc279` (the commit before this spec). Confirm that the server room code, the kit room life and `games/ghost-run/` are unchanged (5.7).
  - Confirm that `games/spirit-board/rules/rules.ts` and the existing flash tests differ from that commit only by the Guide additions (5.6).
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 5. Joint_Tilt: the Pointer moves only when all Guides tilt
  - [x] 5.1 Replace the Tilt_Average with the Joint_Tilt
    - In `games/spirit-board/rules/rules.ts`: add `jointTilt` as in the design section "rules.ts" and Decision 9, and use it in `tiltOf` instead of `averageTilt`. Keep `averageTilt` (jointTilt uses it). Do not change `guideVelocity`, `step` or the constants
    - Update the expected values of the existing Guide tests that assumed the plain average: `rules/rules.test.ts` (the "5.2: the tilt is the componentwise average of the three Counted_Guides" test) and `host/round-host.test.ts` (the "3.1, 3.2: two tilts from two Guides move the Pointer by their average" test). Rename them to say Joint_Tilt. Do not change the golden tests of 1.1 or any flash test
    - _Requirements: 3.1, 3.2, 3.5, 3.6, 3.7, 3.8, 5.1, 5.6_

  - [x] 5.2 Add the Joint_Tilt unit tests
    - In `games/spirit-board/rules/rules.test.ts`: `jointTilt` with two Guides tilting [30, 0] and [10, 0] gives [10, 0]; one Guide at [0, 0] (or inside the dead zone) and one at [30, 0] gives [0, 0]; opposite tilts [20, 0] and [-20, 0] give [0, 0]; one tilt gives that tilt unchanged; [] gives [0, 0]
    - In `games/spirit-board/host/round-host.test.ts`: with two Guides, one at rest and one tilting [30, 0], the Pointer does not move
    - _Requirements: 3.6, 3.7, 3.8, 5.2_

  - [x] 5.3 Checkpoint - Joint_Tilt
    - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Task 1.5 is optional, marked `*`. It stays in the dependency graph, as the workflow requires, and has a wave of its own.
- The design's correctness properties are checked by the unit tests named in the design, so this plan has no property-based test tasks.
- Every task that changes code is run and checked before the next one starts.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3"] },
    { "id": 3, "tasks": ["1.4"] },
    { "id": 4, "tasks": ["1.5"] },
    { "id": 5, "tasks": ["2.1"] },
    { "id": 6, "tasks": ["2.2"] },
    { "id": 7, "tasks": ["2.3"] },
    { "id": 8, "tasks": ["2.4"] },
    { "id": 9, "tasks": ["3.1"] },
    { "id": 10, "tasks": ["3.2"] },
    { "id": 11, "tasks": ["3.3"] },
    { "id": 12, "tasks": ["4"] },
    { "id": 13, "tasks": ["5.1"] },
    { "id": 14, "tasks": ["5.2"] },
    { "id": 15, "tasks": ["5.3"] }
  ]
}
```
