# Implementation Plan: ghost-run-screen

## Overview

The plan builds the Stitchwork big screen for Ghost Run in eight build tasks. The order follows the layers of the design: the theme and look first, then the pure flash and frame maths, then the play scene drawn in layers, then the lobby and end screens. Each build task leaves the repo compiling with all tests green.

The rules in `games/ghost-run/rules/`, `games/ghost-run/constants.ts` and the Round_Host are not changed by this spec. The screen reads `host.view` and draws it. Every test is an example-based Vitest test. The design has no Correctness Properties section, so no property-based tests are added. Canvas code is tested with a fake `Ctx2D` that records calls. DOM code is tested with happy-dom, as in `games/ghost-run/screen.test.ts`.

## Tasks

- [x] 1. Theme, motion, fonts, page look and the drawing context type
  - Create `games/ghost-run/theme.ts` with the palette, `SEAT_COLOURS` in the order red, mustard, mint, sky-white, the Shroud colours, the font stacks and the scene shape constants. The file imports nothing.
  - Create `games/ghost-run/look/motion.ts` with the smoothing, flash, scroll, lift, wobble and lean numbers from the constants table. Keep it free of DOM.
  - Create `games/ghost-run/look/fonts.ts` with `ensureFonts()`. It loads the two font files with `FontFace`, adds each to `document.fonts` after it loads, and catches a failed load so the fallback stacks stay in use.
  - Create `games/ghost-run/look/look.ts` with `injectPageStyle()`. It writes the page `<style>` with only the Theme colours and the two font families.
  - Create `games/ghost-run/screen/ctx2d.ts` with the `Ctx2D` type, a `Pick` of `CanvasRenderingContext2D` as in `games/spirit-board/screen/draw/draw-candle.ts`.
  - Create `games/ghost-run/theme.test.ts` with examples: each palette value in Requirement 1.1; `SEAT_COLOURS` in order; the Shroud colours in Requirement 1.3.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_

- [x] 2. Flash safety logic
  - Create `games/ghost-run/look/flash.ts` with `flashLevel(startsMs, nowMs)` and `snagStartsFlash(startsMs, nowMs)`, as in the design. The level rises from 0 to 0.25 over 80 ms and falls back to 0 over 420 ms. Each start contributes 0 after 500 ms. The file imports no DOM API.
  - Create `games/ghost-run/look/flash.test.ts` with these examples: `flashLevel` at 0, 80 and 500 ms after one start; the level is the maximum over several starts; `snagStartsFlash` on an empty list, and at 499 and 500 ms after the last start.
  - In the same test file, add the flash safety test (Requirement 8.8). Feed a worst case of one snag every 50 ms for 10 seconds, gate each snag with `snagStartsFlash`, sample `flashLevel` every 16 ms, count the rises through 0.05, and assert that the count is 3 or fewer in any 1 second window and that the peak is 0.25 or less.
  - _Requirements: 5.6, 8.1, 8.2, 8.3, 8.4, 8.7, 8.8_

- [x] 3. Frame maths: smoothing, clock, positions and label text
  - Create `games/ghost-run/screen/frame.ts` with the pure functions from the design: `frameDeltaMs`, `smoothStep`, `scrollStep`, `clockText`, `tapeMarkerX`, `obstacleX`, `obstacleVisible`, `ghostX`, `jumpOf`, `snagOf`, `gapLabel`, `ghostNames`, `lobbyStatusText` and `endLabels`, with the `JumpState` type. The file imports only `theme.ts`, `look/motion.ts`, `constants.ts` and the rules types, and has no DOM.
  - Use `smoothStep(drawn, target, frameMs)` as `drawn + (target - drawn) * (1 - 0.75 ** (frameMs / 16.67))`. When `drawn` is null, return the target. Cap `frameDeltaMs` at 100 ms.
  - Clamp `tapeMarkerX` as `290 + clamp(gap, 0, 20) * 24`.
  - Create `games/ghost-run/screen/frame.test.ts` with these examples: `smoothStep` moves 25 % at 16.67 ms and returns the target when `drawn` is null; `frameDeltaMs` caps large gaps; `scrollStep` adds 0.6 times the normal motion when the front ghost is snagged; `clockText(0)` is `1:00`, `clockText(30)` is `0:30` and `clockText(59.5)` is `0:00`; `tapeMarkerX` gives 290 at gap 0, 770 at gap 20 and 770 at gap 25, and 290 at a negative gap; `obstacleX` gives 740 when `t0` equals `time`; `obstacleVisible` is true at -80 and 1040 and false just outside both; `jumpOf` lift is 90 at the window centre; `snagOf` is true at `t0 + k * 0.35 + 0.3`; `gapLabel` with and without a door; `ghostNames` gives the human names and then "Phantom"; `lobbyStatusText` for 0 humans, waiting and joinFailed; `endLabels` for ESCAPED and LOST.
  - _Requirements: 2.5, 2.6, 2.7, 2.8, 3.2, 3.7, 4.4, 4.6, 4.9, 4.10, 4.11, 5.1, 5.2, 5.3, 5.4, 5.5, 6.10, 6.11, 6.12, 7.1, 7.3, 7.5, 7.6_

- [x] 4. Play scene background, smoothing loop and page wiring
  - Create `games/ghost-run/screen/draw-scene.ts` with the felt pattern tile (created once in an offscreen canvas), sky, stars, moon, far hill, near hill, ground rect, pads, ground line and ghost shadows. Use the parallax factors from the constants table.
  - Extend `games/ghost-run/screen.ts`. Call `ensureFonts()` and `injectPageStyle()` on mount. Add a `requestAnimationFrame` loop that runs only while `host.view.phase` is `playing`, draws at most one frame per request, and reads all motion from the rAF timestamp. Keep `drawn` values for distance and gap, set them directly at the start of a round, and move them with `smoothStep` on each later frame. Integrate scroll with `scrollStep`.
  - Add the `shell` part to `GhostRunScreenParts` as `ShellPart`, and keep `mountGhostRunScreen`, `dispose()`, the Start button and the Another run button.
  - Update `clients/screen/ghost-run.ts` to pass the Shell in the `shell` part.
  - Update `games/ghost-run/screen.test.ts` where its stub assertions no longer hold. Add an example that the playing view creates one `<canvas>` and that the Start and Another run buttons still call `host.start()` and `host.playAgain()`.
  - _Requirements: 1.5, 1.6, 1.7, 1.9, 1.10, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_

- [x] 5. Ghosts, name tags, thread, knots, jumps and snags
  - Create `games/ghost-run/screen/draw-ghosts.ts` with the ghost body path, stitch line, patch, eyes, name tag, thread, knots and the snag lean and wobble. The Snag_Visual is read from `credits` and `time`, not from `slowUntil`. Jumps lift each ghost with a sine over the 0.6 s window, up to 90 scene pixels.
  - Thread: a linen rope of width 4.5 through the hand points (ghost top centre plus 43 px in y). Use a quadratic curve with a 24 px control offset for slack segments. Draw the two segments next to a snagged ghost straight.
  - Wire the ghosts into `screen.ts` after the shadows and before the obstacles.
  - Create `games/ghost-run/screen/draw-ghosts.test.ts` with a fake `Ctx2D` and these examples: the ghost body fill uses the Seat_Colour of its index; the name tag width is 34 for a short name; the name tag width grows with a longer name; a snagged ghost is drawn with a rotation of about +14 degrees; a jumping ghost is higher than a grounded one at the window centre.
  - _Requirements: 2.1, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 5.3, 5.4, 5.5_

- [ ] 6. Shroud, gap tape, clock, door, obstacles and snag flash
  - Create `games/ghost-run/screen/draw-shroud.ts` with the big Shroud at the left edge, the reaching hands (tip at `FRONT_X - 40 - 6 * clamp(gap, 0, 20)`, with the path from the design) and the mini Shroud on the gap tape.
  - Create `games/ghost-run/screen/draw-hud.ts` with the gap tape, the Team_Marker, the pocket icon, the title, the gap text from `gapLabel`, the clock from `clockText`, the door spool, the pin cushion obstacles and the snag tint from `flashLevel`.
  - In `screen.ts`, detect each (obstacle, ghost) snag once per round. Use the key `i * 4 + k`, and clear the set at round start. Call `snagStartsFlash` and push the time onto the flash list when a new snag passes the cooldown. Draw the scene layers in the order from Requirement 2.1, with the HUD and the tint last.
  - Create `games/ghost-run/screen/draw-hud.test.ts` with a fake `Ctx2D` and these examples: the gap tape fill is mustard and spans x 290 to 770; the clock text is `m:ss`; the Team_Marker moves to x 770 when the gap is 20 or more; the snag tint alpha is 0 with no flash and 0.25 at its peak; the obstacle is skipped when outside the visible range.
  - Optional extras are listed in task 10. They are not part of this task.
  - _Requirements: 2.1, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 5.1, 5.2, 5.6, 8.1, 8.2, 8.5, 8.6_

- [ ] 7. Lobby view
  - Create `games/ghost-run/screen/lobby-view.ts` with the DOM lobby from Requirement 6. Build the title, tagline, QR card (a 196 px canvas drawn with `shell.drawQr`), the room code, the three rule lines, the seat row with the wavy thread and the ghost slots, the hint and the Start button. Take all text and the disabled state from `lobbyStatusText`. Redraw the QR and the room code on `shell.onInfo`.
  - Show each connected human in its slot as a solid ghost in its Seat_Colour with a name tag. Show each empty slot as a dashed linen outline with the text "Phantom".
  - Replace the stub lobby in `screen.ts` with `lobby-view.ts`. Keep the Start button calling `host.start()`, and do nothing when it is disabled.
  - Create `games/ghost-run/screen/lobby-view.test.ts` (happy-dom, as in `clients/screen/room-view.test.ts`) with these examples: the Start button is disabled with the text "Waiting for a phone..." when `humans` is 0; the waiting text shows when `waiting` is set; the join-failed text shows when `joinFailed` is set; the Start button calls `host.start()` when enabled; the room code text reads "Room" and the code.
  - _Requirements: 1.9, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13_

- [ ] 8. End view
  - Create `games/ghost-run/screen/end-view.ts` with the DOM end screen from Requirement 7. For ESCAPED, show the title, the line, the pocket with four ghosts in their Seat_Colours, and the top band with the dashed stitch. For LOST, show the title, the line and the Shroud at scale 1.5 with its reaching hands.
  - Show three Stat_Plates (distance in whole metres with the label "run", clean waves with the label "clean waves", and snags in mustard with the label "snags") and the Another run button with the hint "Start for another run". Take the text from `endLabels`.
  - Replace the stub end text in `screen.ts` with `end-view.ts`. Keep the Another run button calling `host.playAgain()`. Do not start any Snag_Flash in this view.
  - Create `games/ghost-run/screen/end-view.test.ts` (happy-dom) with these examples: the ESCAPED title and line for an ESCAPED result; the CAUGHT title for a LOST result; three Stat_Plates with the right numbers; the Another run button calls `host.playAgain()`.
  - _Requirements: 1.9, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9_

- [ ] 9. Checkpoint
  - Ensure all tests pass. Run `npx tsc --noEmit`, `npx vitest --run` and `bash .kiro/hooks/check.sh`. Fix any failure before stopping. Do not ask questions.
  - _Requirements: 1.8, 8.7, 8.8_

- [ ]* 10. Optional extras (skipped by default)
  - [ ]* 10.1 Optional: boing sound and WAVE x3 sticker
    - Play a short "boing" sound on each snag in the play view, from the Screen. Show a "WAVE x3" sticker in Londrina Solid at 32 px in mustard, rotated -7 degrees, when three waves in a row are clean.
    - _Requirements: Optional section of requirements.md_
  - [ ]* 10.2 Optional: tangled-thread art on CAUGHT
    - Draw tangled thread on the CAUGHT end screen with plain shapes, in `games/ghost-run/screen/end-view.ts`. Keep it short.
    - _Requirements: Optional section of requirements.md_

## Notes

- Every build task (1 to 8) lists the requirements it covers. The checkpoint (9) lists the requirements it verifies. The optional extras (10) are not build tasks.
- Requirement 1.8 (import rules) and Requirement 8.7 (no DOM in `flash.ts`) are checked by code review and by the checkpoint. No source-scan test is added.
- Requirement 2.8 (one frame per rAF) is checked by code review, not by a test.
- Each build task leaves the stub contract in place until the task that replaces it, so the repo compiles and the tests pass after every task.
- Run tests with `vitest --run`. Do not use watch mode.

## Decisions

- **Eight build tasks in a fixed order.** Each task depends on the files of the one before it, so the waves run one after another.
- **Checkpoint is item 9, and the optional extras are group 10.** The checkpoint is not a build task. Top-level items cannot be optional, so the extras are sub-tasks 10.1 and 10.2 under group 10. Group 10 is a parent, so it stays out of the dependency graph, and its sub-tasks are listed in it.
- **Optional extras are placed in group 10.** This keeps all three extras as optional items and keeps the build tasks free of optional sub-tasks, so every build task appears in the graph.
- **No source-scan tests.** The design's `imports.test.ts` idea is dropped. Requirement 1.8 and 8.7 are checked by review.
- **End view test added.** The design has no `end-view.test.ts` row, but task 8 adds one with example tests so every build task has tests.
- **Ghost names from the link.** `HostView` has no players list, so the names come from `link.players` (design Decision 1). `ghostNames` takes the connected players, sorted by slot.
- **Smoothing formula.** Use `1 - 0.75 ** (frameMs / 16.67)` for each frame (design Decision 4).
- **Gap clamp.** `tapeMarkerX` clamps the gap to 0..20, so the marker stays on the tape when the gap is negative (design Decision 8).
- **Shadows in the scene.** Ghost shadows are drawn with the background in task 4, as the design's draw-scene list names them, not with the ghosts in task 5.
- **Pins and hands.** Pin angles -50, -25, 0, 25 and 50 degrees, and the reaching hand path, come from the design (Decisions 5 and 6). The Shroud body reuses the ghost body path.
- **Thread sag.** The control point sits 24 px below the chord midpoint, which gives a 12 px sag (design Decision 7).
- **Snag key and reset.** A snag is keyed as `i * 4 + k` and the set is cleared at round start (design, Requirement 5.6).
- **Flash colour.** The snag tint uses `#D63A45`, the palette red (design Decision 9).
- **Stub tests updated, not removed.** Task 4 edits `games/ghost-run/screen.test.ts` only where its stub assertions break. Tasks 7 and 8 do the same for the stub lobby and end text.
- **Test environment.** DOM tests use happy-dom. Canvas tests use a fake `Ctx2D` that records calls.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6"] },
    { "id": 6, "tasks": ["7"] },
    { "id": 7, "tasks": ["8"] },
    { "id": 8, "tasks": ["9"] },
    { "id": 9, "tasks": ["10.1", "10.2"] }
  ]
}
```
