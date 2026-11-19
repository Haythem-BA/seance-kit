# Implementation Plan: ghost-run-phone

## Overview

The plan builds the Stitchwork phone for Ghost Run in six build tasks, then a checkpoint and optional extras. The order follows the layers of the design: the theme, kit input and text helpers first, then the page style, then the Ready and Play views with the wiring, then the snag, watch and end views, and last a full-round check. Each build task leaves the repo compiling with all tests green.

The Round_Host, the rules and the Screen are not changed by this spec. The phone reads the messages the Round_Host already sends. Every test is an example-based Vitest test. The design has no Correctness Properties section, so no property-based tests are added. DOM tests use happy-dom, as in `clients/screen/room-view.test.ts`. Canvas tests are not used in this spec.

## Tasks

- [x] 1. Theme, kit inputs, phone constants and text
  - Add `SEAT_NAMES` to `games/ghost-run/theme.ts` as the list RED, MUSTARD, MINT and SKY-WHITE, in Ghost_Index order 0 to 3. Add the example test to `games/ghost-run/theme.test.ts`.
  - Add the optional `onMode` and `countTaps` dependencies to `kit/inputs/flick-input.ts`. `onMode` is called with the new mode only when the mode changes, and never after `stop()`. `countTaps` defaults to `() => true`, and a page tap is ignored when it returns false.
  - Add the kit examples to `kit/inputs/flick-input.test.ts`: `onMode` is called only on a change and not after `stop()`, and a page tap is ignored when `countTaps` returns false.
  - Create `games/ghost-run/phone/constants.ts` with `SNAG_MS = 1000` and `PHONE_VIEWPORT = { width: 390, height: 664 }`.
  - Create `games/ghost-run/phone/text.ts` with every string from Requirements 2 to 6, `positionText(ghost)` for 0 to 3, and `formatRoundEnd(p)`. `formatRoundEnd` shows `distance` as `Math.floor` whole metres, shows `snags` as a whole number, and shows "0" for any value that fails `Number.isFinite`.
  - Create `games/ghost-run/phone/text.test.ts` with examples: `positionText` for 0 to 3, `formatRoundEnd` for finite numbers, `NaN`, strings and missing fields.
  - _Requirements: 1.2, 3.3, 4.1, 4.2, 4.7, 6.4, 6.5_

- [ ] 2. Phone style and page preparation
  - Create `games/ghost-run/look/phone-style.ts` with `phoneStyleText` and `injectPhoneStyle(doc)`. The CSS sets the body background to `#2B3F73` and the body text colour to `#F3E7CF`, with the Figtree body stack from `FONTS`. Titles and buttons use the Londrina Solid stack. The CSS styles `#app > section`, `.ghost-run-view`, `.join-form` and `button`. Buttons are mustard with ink text, a 2 px ink outline and a minimum height of 56 px. The view size is fixed at 390 x 664 px, and `.ghost-run-view` has a minimum height of 100vh.
  - Create `games/ghost-run/look/phone-style.test.ts` with examples: the CSS text contains those values, and calling `injectPhoneStyle` twice adds one style element.
  - Export `preparePhonePage(doc)` from `games/ghost-run/phone.ts`. It calls `ensureFonts(doc)` from `look/fonts.ts` and then `injectPhoneStyle(doc)`. Add the test to `games/ghost-run/phone.test.ts` with both modules spied, checking that each is called once with that document.
  - In `clients/phone/ghost-run.ts`, call `preparePhonePage(document)` before `startPhoneShell`.
  - In `clients/ghost-run/phone/index.html`, replace the body background `#07060a` with `#2B3F73`.
  - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11_

- [ ] 3. Ready and Play views, and phone wiring
  - Create `games/ghost-run/phone/views.ts` with `showReady(view)` and `showPlay(view, ghost, mode)`. `showReady` draws an inline SVG ghost badge in linen from `GHOST_BODY_PATH`, the text "YOU ARE A GHOST", a non-interactive "I'M READY" badge, and no buttons. `showPlay` draws an inline SVG ghost badge in the Seat_Colour of the index, the text from `positionText`, and in flick mode a linen up-arrow with "FLICK UP to jump". In tap mode it shows "TAP TO JUMP" and no arrow or flick text. All text is set with `textContent`.
  - Rewrite `mountGhostRunPhone` in `games/ghost-run/phone.ts`. Remove `GHOST_COLOURS`. Store the Ghost_Index. Ignore a `ghost-index` whose value is not a number from 0 to 3. A lobby `phase` clears the index and shows Ready. `onMode` re-renders Play in the current mode. `countTaps` returns true only while Play is shown. The joined view element gets the class `ghost-run-view`. Keep the Flick_Input start and the `setInput` expectation of `[0, 1]` with no motion grant.
  - Rewrite `games/ghost-run/phone.test.ts`. Its stub `.ghost-box` assertions are replaced by view assertions.
  - Create `games/ghost-run/phone/views.test.ts` (happy-dom) with examples: the Ready text and no buttons, the Play position text for indexes 0 to 3, the flick text and arrow against the tap text, the SVG badge present, and message data never set through `innerHTML`.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 4.3, 4.5, 4.6_

- [ ] 4. Snagged view
  - Add `showSnagged(view)` to `games/ghost-run/phone/views.ts`. It shows "SNAGGED!", "The team is hauling you over", and an inline SVG tangled-thread knot in linen and ink. No name is shown.
  - In `games/ghost-run/phone.ts`, a `snag` message calls `signal()` once, cancels any running timer, shows Snagged, and starts a `SNAG_MS` timer on the injected `setTimer`. When the timer ends, the view shows Play if an index is held, and Ready otherwise. Any other view-changing message cancels the timer. A second `snag` cancels the old timer and starts a new one. `dispose()` cancels the timer as well.
  - Add the examples to `views.test.ts` and `phone.test.ts`: the knot SVG exists and no name is shown; `signal` is called exactly once per snag; the view returns to Play or Ready after 1000 ms with a fake `setTimer`; a second snag restarts the timer; a `ghost-index` during Snagged cancels the timer; `navigator.vibrate` is never called.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 5. Watch and End views, and dispose
  - Add `showWatch(view)` with the text "You are watching this round" to `views.ts`.
  - Add `showEnd(view, text)` to `views.ts`. It takes the strings already formatted by `formatRoundEnd`, and shows "ESCAPED!" or "CAUGHT!", the distance with the label "m run", and the snag count with the label "snags". The view does no number formatting itself. An outcome other than ESCAPED or LOST is ignored, and the current view stays.
  - In `games/ghost-run/phone.ts`, a `watch` message shows Watch. A `round-end` message shows End with the output of `formatRoundEnd`. `dispose()` stops the Flick_Input, removes the message listener, cancels the snag timer and clears the view. No view is drawn after `dispose()`.
  - Add the examples to `views.test.ts` and `phone.test.ts`: the watch text; the ESCAPED and CAUGHT titles; `NaN` and string values show "0"; markup in a message is shown as literal text and creates no elements; `dispose()` clears the view and no view is drawn afterwards.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.8_

- [ ] 6. Full phone check
  - In `games/ghost-run/phone.test.ts`, add one test that sends this sequence through `mountGhostRunPhone` with a fake link and a fake timer: `ghost-index` (ghost 2), `snag`, `round-end` (ESCAPED, with distance and snags), and `phase` lobby.
  - After each message, assert the view text: Play shows "3rd in the row"; Snagged shows its text; End shows "ESCAPED!" with the numbers; Ready shows "YOU ARE A GHOST". Advance the fake timer by 1000 ms during the snag step.
  - Run `npx tsc --noEmit` and `npx vitest --run`. Fix any failure in the phone files.
  - _Requirements: 2.5, 3.1, 5.1, 6.2, 6.8_

- [ ] 7. Checkpoint
  - Ensure all tests pass. Run `npx tsc --noEmit` and `npx vitest --run`. Fix any failure before stopping. Do not ask questions.
  - _Requirements: 1.1, 1.8, 6.6_

- [ ]* 8. Optional extras (skipped by default)
  - [ ]* 8.1 Optional: Android `navigator.vibrate` on snag
    - Call `navigator.vibrate` on snag, guarded by a feature check, on Android only. The tech rule allows haptics only for the player's own tap and the Android jump-scare buzz, so this needs a tech-rule change before it is built.
    - _Requirements: 5.5_
  - [ ]* 8.2 Optional: snag text check
    - Add one test that asserts the snag strings match Requirement 5.3 exactly.
    - _Requirements: 5.3_

## Notes

- Build tasks 1 to 6 each list the requirements they cover. The checkpoint (7) lists the requirements it verifies.
- Optional extras (8) are not build tasks, and they are skipped by default.
- No property-based tests are added, because the design has no Correctness Properties section.
- DOM tests use happy-dom. Canvas tests are not used in this spec.
- No source-scan test is added beyond the existing `tests/imports.test.ts`.
- Run tests with `vitest --run`. Do not use watch mode.
- The Round_Host, the rules and the Screen are not changed by this spec.

## Decisions

- **Eight task groups in a fixed order.** Tasks 1 to 6 are build tasks, the checkpoint is 7, and the optional extras are group 8 with sub-tasks 8.1 and 8.2.
- **Ready has no seat name and no seat argument.** `showReady(view)` takes no seat parameter. Requirement 2.2 shows a neutral linen ghost. The design's `showReady(view, seat)` signature and its Ready decision are stale.
- **Play shows no seat-name line.** The design's "YOU ARE THE <SEAT_NAME> GHOST" line is not in Requirement 3.2, so it is not built. `SEAT_NAMES` is still added for Requirement 1.2.
- **cleanWaves is not shown.** The design decision that mentions cleanWaves is stale. Requirement 6.5 names only distance and snags.
- **showEnd takes formatted text.** `showEnd` takes the already formatted strings from `formatRoundEnd`, so the view does no number formatting.
- **Unknown round-end outcome is ignored.** The requirements name only ESCAPED and LOST, so any other outcome leaves the current view in place.
- **fonts.ts and the import test are unchanged.** `ensureFonts` already takes a document argument. `tests/imports.test.ts` already allows `clients/phone/ghost-run.ts` to import `games/ghost-run/phone.ts`, so no import test is changed.
- **Joined view class.** The joined view element gets the class `ghost-run-view`. The phone style uses it for the full-viewport Play rule (Requirement 1.11).
- **Haptics off.** Snag uses `signal()` only. Optional extra 8.1 is the only path that calls `navigator.vibrate`, and it needs a tech-rule change first.
- **Pre-round taps gated.** The page-tap listener is live before the join form, so `countTaps` returns true only while Play is shown.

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
    { "id": 7, "tasks": ["8.1", "8.2"] }
  ]
}
```
