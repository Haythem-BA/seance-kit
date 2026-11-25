# Implementation Plan: spirit-board-kit-look

## Overview

Six tasks in the order of `design.md`: tokens and font, lobby and round CSS, Board and Planchette, Room_Stars and Night_Shade, Candle/Heart/ends, then a checkpoint. Each build task leaves the repo compiling with its tests passing, and updates the old tests it breaks in the same task.

The Correctness Properties are covered by example tests, so no property-based tests are added. The Chrome look check is done by Claude after each task, not by Kiro.

## Tasks

- [x] 1. Tokens and font
  - In `games/spirit-board/theme.ts`, add the new tokens and change the values of design.md "Tokens" (including `nightShade`, `phoneShadow`, `phonePressed`), and add the three `fonts` entries. Change no other token. (Changed by the spirit-board-phone-look spec, 2026-11-26: phoneShadow and phonePressed are removed again.)
  - In `games/spirit-board/look/look.ts`, add `screenFontStack()`, add `--f-screen` to `themeVars()`, and make the two `PHONE_CSS` replacements. (Changed by the spirit-board-phone-look spec, 2026-11-26: these two PHONE_CSS replacements are removed.)
  - In `games/spirit-board/look/fonts.ts`, add `FONT_FILES.screen` and `loadScreenFont`; in `games/spirit-board/screen.ts`, call `loadScreenFont` instead of `loadThemeFonts`. The phone keeps `loadThemeFonts`. (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone now loads Fredoka, not IM Fell.)
  - In `clients/spirit-board/index.html`, change the inline body background to `#1b1038`. The phone page keeps `#07060a` (`phoneShadow`). (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone page body is now #1b1038.)
  - In the Fog contrast test, check `ghostWhite`, `ghostDim` and `moon` instead of `greyItalic` (design "Tokens").
  - Update the tests that pin old values (`look/look.test.ts`, `look/fonts.test.ts`, `tests/spirit-board-look-files.test.ts`, `look/flash-guard.test.ts` if it pins values). Do not loosen a contrast or flash limit; if one fails, stop and ask.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 6.3, 6.4, 6.6_

- [x] 2. Lobby and round CSS
  - Copy `.kiro/specs/spirit-board-kit-look/screen-css-v2.css` into `SCREEN_CSS` in `games/spirit-board/look/look.ts` with the changes of design section 1. Keep the old rules listed there.
  - In `games/spirit-board/screen/lobby-view.ts`, change rule lines 2 and 3, remove the inline font and colour styles named in design section 1, pass the caption colours, and add the Wait_Hint (`WAIT_HINT_TEXT`, hidden when a human Player has joined).
  - In `games/spirit-board/screen/round-view.ts`, set the corner fonts and colours and the status line colour.
  - Update `screen/lobby-view.test.ts`, `screen/round-view.test.ts` and `look/look.test.ts`. Keep the 8-Player fit test.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 3.1, 3.2, 6.5_

- [x] 3. Board and Planchette
  - In `games/spirit-board/screen/screen-frame.ts`, change the YES/NO, ornament and Won name colours (design section 2).
  - In `games/spirit-board/screen/draw/draw-board.ts`, use `screenFontStack()` at weight 600, change the constants, the panel shadow and outline, and the blank and Spelled_Letter colours (design section 2).
  - In `games/spirit-board/screen/draw/draw-planchette.ts`, draw the Planchette_Shape with the path, `WINDOW_R`, ring, arrow and shadow of design section 3. Keep the box, window centre, tremble, shake and Lost opacity. If `WINDOW_R` is used outside this file, stop and ask.
  - Update the tests that pin these values.
  - _Requirements: 4.1, 4.2, 4.3, 6.2_

- [x] 4. Room_Stars and Night_Shade
  - Export `hash01` from `games/spirit-board/look/motion-paths.ts` and add the constants of design section 4 to `games/spirit-board/look/motion.ts`.
  - In `games/spirit-board/screen/screen-frame.ts`, add the `"stars"` part to the Playing and Won parts and the `stars` and `nightShade` fields (design section 4).
  - In `games/spirit-board/screen/draw/draw-room.ts`, draw the Room_Stars and the Night_Shade in the order of design section 4. Change nothing else in the order.
  - Add the tests of the Testing Strategy for `screen-frame.test.ts`, `draw-room.test.ts` and the Night_Shade flash test (Property 2) in `look/flash-guard.test.ts`.
  - _Requirements: 4.4, 4.5, 4.6, 4.7, 6.3_

- [x] 5. Candle, Heart and ends
  - In `games/spirit-board/screen/draw/draw-candle.ts`, change the wax, shade, outline, dish and Cost_Text as in design section 5. Do not change burn-down, flicker, stub, smoke, ember or glow.
  - In `games/spirit-board/screen/draw/draw-heart.ts`, add the outline and the fixed highlight.
  - In `games/spirit-board/screen/draw/draw-ends.ts`, change the Won and Lost text fonts and draw the new Ghost_Figure face and tail (design section 5); set `GHOST_EYE_STRETCH` 1.15 and `GHOST_OPACITY` 0.85. Do not change the jump scare.
  - Update `screen/draw/draw-ends.test.ts`, `look/motion.test.ts` and `look/motion-paths.test.ts` where they pin these values.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 6.2_

- [x] 6. Checkpoint - spirit board kit look
  - Run `bash .kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run` from the workspace root. All three must pass.
  - _Requirements: 6.1, 6.6_

## Notes

- Sub-agents do not edit this file. The main agent ticks each task with `task_update`, using the full task id (number and title).
- The Chrome look check at 1280 x 720 is done by Claude after each task.
- Use no name from `.kiro/trademarks.txt`; write "spirit board" in lowercase in prose.

## Decisions

- Room_Stars and Night_Shade are their own task, so the new behaviour is reviewed apart from the plain colour changes.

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
