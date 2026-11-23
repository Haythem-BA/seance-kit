# Implementation Plan: haunted-canvas

## Overview

The plan has four build groups and a checkpoint. Group 1 makes the game folder, the pure rules and the registration. Group 2 adds the Canvas_Host. Group 3 adds the two screen views. Group 4 adds the three phone views. Group 5 is the checkpoint. The spec `point-input` must be done first, because task 4.2 uses `kit/inputs/point-input.ts`. Groups 6 and 7 change the aim grip. Group 8 removes the second smoothing on the screen. Groups 9 to 11 change the look to the White_Theme (Requirements 9 and 10), and group 12 is its checkpoint.

Each task runs in its own sub-agent (`run-task-groups.md`). After each task, the PostTaskExec hook runs `.kiro/hooks/check.sh` and commits only when every check passes. Each task leaves the repo compiling with all tests green.

All code follows the steering: no enums, namespaces or parameter properties; `import type` for type-only imports; relative imports end in `.ts`; unit tests sit next to the code. Do not change `games/ghost-run/`, `games/spirit-board/` or `kit/`. Look tasks (3.1, 3.2, 4.1, 4.2, 4.3) copy the sizes and colours of the design sections "Screen layout" and "Phone layout"; the Chrome look check against the mockups is done after the task, not by Kiro.

## Tasks

- [x] 1. Game folder, rules and registration
  - [x] 1.1 Add the game folder and the pure rules
    - Create `games/haunted-canvas/` with `game.yaml`, `constants.ts` and `theme.ts` as in the design table "Files", and the rules files `rules/pictures.ts`, `rules/brush.ts`, `rules/vote.ts`, `rules/messages.ts` as in the design sections "Picture_List", "Brush", "Game messages" and "Vote rules". Copy the Picture `d` strings exactly.
    - Add `screen.ts` and `phone.ts` as stubs: `mountHauntedCanvasScreen(parts)` and `mountHauntedCanvasPhone(parts)` return `{ dispose() {} }`, and `preparePhonePage(doc)` does nothing yet. Add one small `.ts` file in each of `host/`, `screen/`, `phone/`, `look/` (for example `look/fonts.ts` with `ensureFonts` from the design table), so the folders exist.
    - Run `bash .kiro/hooks/new-game-check.sh haunted-canvas`. Every line must be PASS.
    - Test:
      - `rules/brush.test.ts`: a valid Brush_Input parses; each bad case of Requirement 8.2 gives null; `brushInput` rounds x and y to 4 decimals and parses back; `defaultColour(7)` is 1 (8.2)
      - `rules/vote.test.ts`: `leaders` with a tie and with no vote; `pickPicture` with a fixed random picks from the leaders and from all 7 when there is no vote; `secondsLeft` rounds up and is never below 0; `allVoted` is false for no players (2.4)
      - `rules/messages.test.ts`: `left` and `paint` parse; extra keys, `s` 11, `pic` 7 and `pic` 1.5 give null (8.3)
    - _Requirements: 1.1, 1.4, 2.4, 8.2, 8.3_

  - [x] 1.2 Register the game and add the page entries
    - Do the registration as in `.kiro/steering/new-game.md` step 5, but with status `"live"` and `href: "/haunted-canvas/"` in `clients/picker/games.ts`, line "Paint one picture together", and an own 64 × 64 SVG picture (a brush or a palette) with stroke `#d9b86a`. Add `/haunted-canvas` and `/haunted-canvas/phone` to `server/static-files.ts` (and its comment), and `hauntedCanvas` and `hauntedCanvasPhone` to `vite.config.ts`.
    - Create `clients/haunted-canvas/index.html`, `clients/haunted-canvas/phone/index.html`, `clients/screen/haunted-canvas.ts` and `clients/phone/haunted-canvas.ts`, copied from the Ghost Run ones, as in the design table "Files".
    - Change no other game's entry.
    - Fix the tests that a third game breaks:
      - `clients/picker/picker.test.ts` ("renders a fourth entry …", about line 96): it adds two entries to `GAMES` and expects 4. Change it to expect `GAMES.length + 2` cards and to read the last card, with the same meaning.
      - `tests/imports.test.ts` (about line 251): add two allow lines, `games/haunted-canvas/screen.ts` from `clients/screen/haunted-canvas.ts` and `games/haunted-canvas/phone.ts` from `clients/phone/haunted-canvas.ts`, next to the Ghost Run lines.
    - Test:
      - `clients/picker/games.test.ts`: the third entry is Haunted Canvas, live, href `/haunted-canvas/` (1.2)
      - `server/static-files.test.ts`: `/haunted-canvas` and `/haunted-canvas/phone` redirect with 301 (1.2)
    - _Requirements: 1.2, 1.3_

- [x] 2. Canvas_Host
  - [x] 2.1 Add the Canvas_Host vote flow
    - Create `games/haunted-canvas/host/canvas-host.ts` with the types of the design section "Canvas_Host": start, `onEvent` votes, `tick` with `left` and the vote end, `onPlayers` with the private state for a new or returning player and the removal of a gone one. `brush()`, `newPicture()` and `clearAll()` come in task 2.2; here they can be left out of the object or do nothing.
    - Read `games/ghost-run/host/round-host.ts` for how a host uses the link, but do not import from it.
    - Test in `games/haunted-canvas/host/canvas-host.test.ts`, with a fake link, clock and `every`:
      - start broadcasts `vote-open` with id 1 and the 7 names (2.1)
      - a second vote of the same player replaces the first (2.2)
      - no `left` before the first vote; then one `left` per whole second (2.3, 2.5)
      - the vote ends at 0 s and when every connected player voted: `vote-close`, then `paint` with the picked index (2.4)
      - a tie uses the random source (2.4)
      - a wrong id or a `c` of 7 is ignored (2.6)
      - a new player gets `vote-open` privately during the vote (7.3)
      - a gone player's vote no longer counts (7.4)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 7.3, 7.4_

  - [x] 2.2 Add brushes, New picture and Clear all to the host
    - Add `onInput` with `parseBrushInput`, `brush(id)`, `newPicture()` and `clearAll()` to the Canvas_Host, as in the design. `onChange` runs for a first Brush and for a change of down, colour or size, not for x or y alone.
    - Test in `canvas-host.test.ts`:
      - a valid input is stored, a bad one keeps the last Brush (8.2)
      - x alone changes no `onChange`; down does (4.5)
      - `newPicture` gives phase `"vote"`, id + 1, a `vote-open` broadcast, `clears` + 1, and keeps the brushes (7.2)
      - `clearAll` gives `clears` + 1 and sends nothing (7.1)
      - a new player during paint gets `paint` privately (7.3)
      - a gone player's Brush is removed (7.4)
    - _Requirements: 4.5, 7.1, 7.2, 7.3, 7.4, 8.2_

- [x] 3. Screen views
  - [x] 3.1 Add the screen stage and the Pick view
    - Create `screen/stage.ts` (`fitStage`), `look/screen-style.ts` and `screen/pick-view.ts` as in the design section "Screen layout", Pick view. Build the cards from `PICTURES` with `createElementNS`. Draw the QR with `shell.drawQr` and the Room_Code from `shell.info()`, like `games/ghost-run/screen/lobby-view.ts`.
    - In `screen.ts`, replace the stub: inject the style and fonts, create the Canvas_Host (`now`, `every` from `win`, `Math.random`), and show the Pick view in phase `"vote"`, updated on `onChange`. The phase `"paint"` can show an empty stage until task 3.2.
    - Test in `screen/pick-view.test.ts` (jsdom): 7 cards in list order; one vote dot per vote in the voter's colour; the lead class on the leaders; "Waiting for a vote" before the first vote and the seconds after (2.1, 2.2, 2.3)
    - _Requirements: 2.1, 2.2, 2.3, 8.4_

  - [x] 3.2 Add the screen Paint view
    - Create `screen/paint-layer.ts` (`smoothToward`, `paintSegment`, `clearLayer`) and `screen/paint-view.ts` as in the design section "Screen layout", Paint view and "Frame loop". In `screen.ts`, show the Paint view in phase `"paint"` and run the `requestAnimationFrame` loop only in that phase. Wire "New picture" to `host.newPicture()` and "Clear all" to `host.clearAll()`; clear the layer when `view.clears` changes.
    - Test in `screen/paint-layer.test.ts`: `smoothToward` moves part of the way and never past the target; a 0 ms frame does not move (4.4). `paintSegment` calls `moveTo`, `lineTo` and `stroke` with the colour, width and round cap on a recording fake context (4.3).
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 7.1, 7.2, 7.4_

- [x] 4. Phone views
  - [x] 4.1 Add the phone page style and the Vote view
    - Create `look/phone-style.ts` and `phone/vote-view.ts` (a kit `VoteView` with Picture cards) as in the design section "Phone layout". In `phone.ts`, replace the stubs: `preparePhonePage` loads the fonts and the style; `mountHauntedCanvasPhone` shows "Waiting for the screen…", handles `vote-open`, `vote-close`, `left` and `joined` with `createVoteInput` from `kit/inputs/vote-input.ts`, and ignores what it cannot parse.
    - Test in `phone/vote-view.test.ts` (jsdom): 7 cards with the names; a tap on card 3 sends `{ k: "vote", id, c: 3 }` and marks it; a tap on another card moves the mark; "Your vote:" shows the name; "Ends in" shows `left` (3.1, 3.2, 3.3)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 8.3_

  - [x] 4.2 Add the phone Paint view with the Point_Input
    - Create `phone/paint-view.ts` as in the design sections "Phone layout" and "Phone flow". On `paint`, show the Paint view, start `mountPointInput` once with `grants.shake`, and call `center()` each time. Send `brushInput` on every change. Pad down and up, colour taps, "Center my brush", fallback text and `drag`.
    - Test in `games/haunted-canvas/phone.test.ts` (jsdom, fake link): `paint` shows the view and sends `[0.5, 0.5, 0, slot mod 6, 1]`; pad down sends down 1 and "Painting…", up sends 0; a colour tap changes the colour in the next input; "Center my brush" calls center; a new `vote-open` sets down 0 (5.2–5.6)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 7.5_

  - [x] 4.3 Add the Brush settings sheet
    - Create `phone/settings-sheet.ts` as in the design section "Phone layout", Settings_Sheet. The gear opens it; Speed calls `point.setSpeed`; Size changes the Brush size; "Done" closes; down is 0 while it is open.
    - Test in `phone/settings-sheet.test.ts` (jsdom): `role="dialog"`; Normal and Medium marked at start; "Fast" calls `setSpeed("fast")` and marks it; "Big" sends size 2 in the next input; the summary text updates; "Done" closes; down is 0 while open (6.1–6.5)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ]* 4.4 Add a property test for the Brush_Input parser
    - In `rules/brush.test.ts`, with fast-check: `parseBrushInput(brushInput(b))` equals `b` (x and y rounded) for any valid Brush, and any array that is not 5 numbers gives null.
    - _Requirements: 8.2_

- [x] 5. Checkpoint - haunted canvas
  - Run `npx tsc --noEmit`, `npx vitest --run`, `bash .kiro/hooks/check.sh` and `bash .kiro/hooks/new-game-check.sh haunted-canvas`. Ensure all of them pass. If one fails, stop and report which one and why.


- [x] 6. Aim grip
  - [x] 6.1 Use the Orientation_Grant and the remote text
    - In `games/haunted-canvas/phone.ts`: the parts type becomes `grants: { tilt: Grant }`, and `mountPointInput` gets `grant: grants.tilt` (design section "Phone flow").
    - In `games/haunted-canvas/phone/paint-view.ts`: the pad line in sensor mode becomes "Point the phone like a TV remote" (design section "Phone layout").
    - In `games/haunted-canvas/phone.test.ts`: the setup passes `grants: { tilt: ... }` instead of `shake`. Add one test: in sensor mode the pad line is "Point the phone like a TV remote" (5.2).
    - Needs point-input task 5.2 done first.
    - _Requirements: 5.2_

- [x] 7. Checkpoint - aim grip
  - Run `npx tsc --noEmit`, `npx vitest --run`, `bash .kiro/hooks/check.sh` and `bash .kiro/hooks/new-game-check.sh haunted-canvas`. Ensure all of them pass. If one fails, stop and report which one and why.

- [ ] 8. Smooth screen dot
  - [ ] 8.1 Draw the screen dot at the latest Brush position
    - In `games/haunted-canvas/screen/paint-view.ts`, `frame(now)`: the drawn position is the target (`brush.x * CANVAS_W`, `brush.y * CANVAS_H`) on every frame. Remove `smoothToward`, `lastTime` and the `dt` code. Keep the down-to-down `paintSegment` from the previous drawn position to the new one, and `resetTracking` (design section "Screen layout", Frame loop).
    - In `screen/paint-layer.ts`, remove `smoothToward` and its import. In `constants.ts`, remove `SMOOTH_KEEP`, `SMOOTH_REF_FRAME_MS` and `FRAME_MS_MAX`.
    - In `screen/paint-layer.test.ts`, remove the two `smoothToward` tests. Keep the `paintSegment` test.
    - Test in a new `screen/paint-view.test.ts` (jsdom, a fake host with one player and a fake shell like `screen/pick-view.test.ts`): after `sync()` and one `frame`, the dot `left`/`top` is the Brush position on the canvas; after the Brush moves, the next `frame` puts the dot exactly at the new position (4.2, 4.4)
    - _Requirements: 4.2, 4.3, 4.4_

- [x] 9. White theme tokens and font
  - [x] 9.1 Add the White_Theme tokens and the Nunito font
    - In `games/haunted-canvas/theme.ts`, add the `PALETTE` keys of the design section "White_Theme" next to the look A keys (keep the look A keys and `FONTS.body`, `FONTS.caps` until task 11.5, so the style files still compile). Add `FONTS.ui = "Nunito"`. Change the top comment to the White_Theme.
    - Replace `look/fonts.ts`: `FONT_CSS_URL` and `ensureFonts(doc)` add one `<link rel="stylesheet" id="hc-font-link">` to `<head>`; a second call adds no second link. Remove the IM Fell English loading. `ensureFonts` keeps returning a promise that always resolves.
    - In `clients/haunted-canvas/index.html` and `clients/haunted-canvas/phone/index.html`, set the body background to `#ffffff`.
    - Test in a new `games/haunted-canvas/theme.test.ts`: `PALETTE.accent` is `#f08a24`, `tint` `#fff4e8`, `text` `#1d1d1f`, `muted` `#6e6e78`, `card` `#f6f6f8`, `paintBg` `#f2f2f5`; `FONTS.ui` is `"Nunito"`; every `PALETTE` value is `#rrggbb` or `rgba(…)` (9.2, 9.3)
    - _Requirements: 9.2, 9.3_

- [ ] 10. Screen views in the White_Theme
  - [x] 10.1 Style the screen page and the Pick view
    - In `look/screen-style.ts`, change the page rules, the stage and every Pick view rule (`.hc-title` to `.hc-code`) to the design section "Screen layout", Pick view. Font stack `'${FONTS.ui}', system-ui, sans-serif`. Colours from the new `PALETTE` keys only. `html` white, `html:has(.hc-stage-paint)` `paintBg`, `body` transparent `!important`. Remove the `.hc-stage::after` vignette.
    - In `screen/pick-view.ts`, the Blank card uses stroke `PALETTE.faint` and dash `"8 7"`.
    - The Paint view rules stay for task 10.2. No new test: the look is checked in Chrome against W_Pick.
    - _Requirements: 2.1, 2.3, 9.1, 9.2, 9.4_

  - [ ] 10.2 Style the screen Paint view
    - In `look/screen-style.ts`, change every Paint view rule (`.hc-canvas-area` to `.hc-code-paint`, the dots and the tags) to the design section "Screen layout", Paint view. Add `.hc-stage-paint` (background `paintBg`). Remove `.hc-paint-vignette`.
    - In `screen/paint-view.ts`: add the class `hc-stage-paint` to the stage; remove the vignette element; the hint text is "Point your phone like a TV remote. Hold your thumb down to paint."; the swatch sits in a 30 px slot with no border. In `constants.ts`, `CANVAS_W = 880` and `CANVAS_H = 704`.
    - Fix the test in `screen/paint-view.test.ts` if it used the old canvas numbers (read them from `constants.ts`). The look is checked in Chrome against W_Paint.
    - _Requirements: 4.1, 4.2, 4.5, 9.1, 9.2, 9.4, 9.5_

- [ ] 11. Phone views in the White_Theme
  - [ ] 11.1 Style the phone page and the Vote view
    - In `look/phone-style.ts`, change the page rules, the waiting line, the button rules (primary and ghost) and every Vote view rule to the design section "Phone layout", Buttons and Vote view. Font stack `'${FONTS.ui}', system-ui, sans-serif`. Colours from the new `PALETTE` keys only. The Paint view and Settings_Sheet rules stay for tasks 11.2 and 11.3.
    - In `phone/vote-view.ts`: the name label shows "<name> · vote" (empty when there is no name); the line is "You can change your vote until time runs out."; the Blank card uses stroke `PALETTE.faint` and dash `"8 7"`.
    - No new test. Run the existing `phone/vote-view.test.ts`. The look is checked in Chrome against W_PhoneVote.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 9.1, 9.2, 9.4_

  - [ ] 11.2 Style the phone Paint view
    - In `look/phone-style.ts`, change every Paint view rule (`.hc-paint` to `button.hc-center`) to the design section "Phone layout", Paint view. `.hc-pad-dot` gets the white border and the dark ring.
    - In `phone/paint-view.ts`: the gear button holds the SVG gear icon of the design (built with `createElementNS`, `aria-hidden="true"`), not the "⚙" text; the `aria-label` stays; remove the inline `border` of the pad dot; the Bone white button gets a class for its edge.
    - No new test. Run the existing `phone.test.ts`. The look is checked in Chrome against W_PhonePaint.
    - _Requirements: 5.1, 5.8, 9.1, 9.2_

  - [ ] 11.3 Style the Settings_Sheet
    - In `look/phone-style.ts`, change every Settings_Sheet rule to the design section "Phone layout", Settings_Sheet.
    - In `phone/settings-sheet.ts`: add the handle first; put the preview box and a text block ("Your brush" over the summary) in one head row; add a dot of `phonePx` in the Brush colour inside each Size option, before the name; the start colour is `COLOURS[0].hex`, not a `"#000000"` literal. Keep `role="dialog"`, `aria-pressed` and the button names.
    - No new test. Run the existing `phone/settings-sheet.test.ts`. The look is checked in Chrome against W_PhoneSettings.
    - _Requirements: 6.1, 6.5, 9.1, 9.2, 9.4_

  - [ ] 11.4 Add the phone join header and style the join view
    - Create `phone/join-header.ts` with `buildJoinHeader(doc)` as in the design section "Phone join view". Re-export it from `phone.ts`. In `clients/phone/haunted-canvas.ts`, pass `joinHeader: buildJoinHeader` to `startPhoneShell`. Do not change `clients/phone/shell.ts` or `clients/phone/join-form.ts`.
    - In `look/phone-style.ts`, add the join and start view rules of that section (the two sections, `.hc-join-*`, the join form, the hidden room field, the start view).
    - Test in a new `phone/join-header.test.ts` (jsdom): the title, heading, line and note texts; with `?room=kxqp` the line "Room KXQP" and the class `has-room`; with no room, no room line and no class (10.1, 10.3)
    - The look is checked in Chrome against W_PhoneJoin: with `?room=`, with no room, and after a wrong code.
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 9.6_

  - [ ] 11.5 Remove the look A tokens
    - In `theme.ts`, remove every look A key from `PALETTE` and `body`, `caps` from `FONTS`, so only the keys of the design section "White_Theme" are left. Fix any file that still uses an old key.
    - In `theme.test.ts`, add: the `PALETTE` keys are exactly the design keys, and `FONTS` has only `ui` (9.1, 9.2).
    - _Requirements: 9.1, 9.2_

- [ ] 12. Checkpoint - white theme
  - Run `npx tsc --noEmit`, `npx vitest --run`, `bash .kiro/hooks/check.sh` and `bash .kiro/hooks/new-game-check.sh haunted-canvas`. Ensure all of them pass. If one fails, stop and report which one and why.

## Decisions

- **Four build groups, nine build tasks, one optional task, one checkpoint.** Each task touches one or two new files, so a small model can do it in one run.
- **Stubs first.** Task 1.1 writes stub `screen.ts` and `phone.ts`, so the registration in task 1.2 compiles before the views exist.
- **Live in the picker at once.** The user wants to play it on the phone. Only the `live` branch deploys, so master can show it early.
- **No tasks.meta.json.** The only property test is optional.
- **Look is checked in Chrome.** jsdom has no layout, so sizes and fits (3.4, 5.8) are checked against the mockups after each look task.
- **No screen smoothing (user, 2026-11-23).** Task 8.1 removes the screen smoothing code instead of setting it to 0: less code and no `0 ** 0` edge case.
- **White theme (user, 2026-11-23).** The user chose the simple white theme on 2026-11-23. Groups 9 to 11 change the look one view per task. The look A keys stay in `theme.ts` until task 11.5, so each task compiles.
- **Join view without a shell change.** Task 11.4 uses the shell's existing `joinHeader` option and CSS only.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"]},
    { "id": 1, "tasks": ["1.2"]},
    { "id": 2, "tasks": ["2.1"]},
    { "id": 3, "tasks": ["2.2"]},
    { "id": 4, "tasks": ["3.1"]},
    { "id": 5, "tasks": ["3.2"]},
    { "id": 6, "tasks": ["4.1"]},
    { "id": 7, "tasks": ["4.2"]},
    { "id": 8, "tasks": ["4.3"]},
    { "id": 9, "tasks": ["5"]},
    { "id": 10, "tasks": ["6.1"]},
    { "id": 11, "tasks": ["7"]},
    { "id": 12, "tasks": ["8.1"]},
    { "id": 13, "tasks": ["9.1"]},
    { "id": 14, "tasks": ["10.1"]},
    { "id": 15, "tasks": ["10.2"]},
    { "id": 16, "tasks": ["11.1"]},
    { "id": 17, "tasks": ["11.2"]},
    { "id": 18, "tasks": ["11.3"]},
    { "id": 19, "tasks": ["11.4"]},
    { "id": 20, "tasks": ["11.5"]},
    { "id": 21, "tasks": ["12"]}
  ]
}
```
