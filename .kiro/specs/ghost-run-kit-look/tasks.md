# Implementation Plan: ghost-run-kit-look

## Overview

Six build tasks, then a checkpoint, in the order of `design.md`: tokens and font, the Night_Scene, the ghosts and the Shroud, the HUD with the Tombstone and the Gate, the lobby and end views, then the phone. Each build task leaves the repo compiling with its tests passing, and updates the old tests it breaks in the same task.

The Correctness Properties are covered by example tests, so no property-based tests are added. The Chrome look check is done by Claude after tasks 4, 5 and 6, not by Kiro. Task 6 needs `kit/look/phone-kit.ts` (phone-kit-look spec); if that file does not exist, stop and say so.

## Tasks

- [x] 1. Tokens, font and page
  - In `games/ghost-run/theme.ts`, change the values and add the tokens of design.md "Tokens" (PALETTE changed values, PALETTE new tokens, SHROUD), set `FONTS` as in design.md "Font", and change the header comment. Change no other export.
  - In `games/ghost-run/look/fonts.ts`, load the one Fredoka face as in design.md "Font" (`FONT_FILES = { kit: … }`). The promise still always resolves.
  - In `games/ghost-run/look/look.ts`, change `pageStyleText()` as in design.md section 1 (h1, button, button:disabled, button:focus-visible).
  - In `games/ghost-run/screen/draw-hud.ts`, `drawSnagTint` uses `PALETTE.snagTint`. Change nothing else in that file in this task.
  - In `clients/ghost-run/index.html` set the inline body background to `#2d1a5c`; in `clients/ghost-run/phone/index.html` to `#1b1038`.
  - Update the tests that pin the old values (`games/ghost-run/theme.test.ts` incl. its colour pattern for `#rrggbbaa`, `look/look.test.ts`; add `look/fonts.test.ts` for the one Fredoka face). `look/flash.test.ts` must pass unchanged. Do not loosen a contrast or flash test; if one fails, stop and ask.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 8.2, 8.5_

- [x] 2. Night scene
  - In `games/ghost-run/screen/draw-scene.ts`, draw the sky, stars, Smiling_Moon, hills and ground exactly as in design.md section 2. Remove `feltFill`, the felt dots, `STAR_ARM`, the moon ring and hole fields and `FAR_HILL_DASH_DROP`. Keep every position, scroll factor and the shadows.
  - In `games/ghost-run/screen/stage.ts`, set the end stage background of design.md section 2 (stars over `denim`); with `art` it stays `"transparent"`. Update its doc comment.
  - Create `screen/draw-scene.test.ts` (it does not exist yet) and update `screen/stage.test.ts` as in the design Testing Strategy (and `screen/lobby-view.test.ts` only if it pins the stage background).
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 8.4_

- [x] 3. Ghost face, rope and Shroud
  - Create `games/ghost-run/look/ghost-face.ts` with `GHOST_FACE`, `GHOST_OUTLINE` and `ghostFaceSvg` exactly as in design.md section 3, and `games/ghost-run/look/ghost-face.test.ts` (8 elements in order, fill and outline passed through).
  - In `games/ghost-run/screen/draw-ghosts.ts`, draw the body outline, highlight and face, the pill name tag and the Moon_Rope as in design.md section 3. Remove `drawStitch` and `drawPatch`. Keep `ghostPoses`, `bodyPath`, `hopLift` and `nameTagWidth` as they are.
  - In `games/ghost-run/screen/draw-shroud.ts`, draw the solid rim, remove the patch, and stroke each hand twice (design.md section 3, `HAND.width` 11, `HAND_RIM_WIDTH` 16).
  - Do not change `lobby-view.ts`, `end-view.ts` or `phone/views.ts` in this task (tasks 5 and 6 use `ghostFaceSvg`).
  - Update `screen/draw-ghosts.test.ts` where it pins the old drawing; add a small `screen/draw-shroud.test.ts` (rim with no dash, no patch, hands rim 16 then body 11).
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. HUD, tombstone and gate
  - In `games/ghost-run/screen/draw-hud.ts`, draw the Gap_Tape, Team_Marker, Gate_Icon, title, clock, gap text, Gate and Tombstone exactly as in design.md section 4 and its Constants table. Remove `pocketPath`, the spool fields of `DOOR` and `DOOR.scale`, and the five fixed colours. Keep every x, y and draw range.
  - In `games/ghost-run/screen/frame.ts`, `gapLabel` says "to the gate" (design.md section 4).
  - Update `screen/draw-hud.test.ts` and the `gapLabel` tests in `screen/frame.test.ts`.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 8.4_

- [x] 5. Lobby and end views
  - In `games/ghost-run/screen/lobby-view.ts`, set the inline styles of design.md section 5 (table and `makeStartButton`), add the rule panel, remove the dashed QR border and the inner button span, hide the notice when empty, and use `ghostFaceSvg(doc, colour, GHOST_OUTLINE.seat)` for the seat ghosts. Keep the texts (except the title "Ghost Run"), the element order and the click handlers.
  - In `games/ghost-run/screen/end-view.ts`, set the inline styles and draw the escaped and caught art of design.md section 6. Use `ghostFaceSvg(doc, colour, GHOST_OUTLINE.end)` in `ghostGroup`. No animation.
  - In `games/ghost-run/screen/frame.ts`, change the end titles and the four escaped lines (design.md section 6). Keep the outcome values.
  - Update `screen/lobby-view.test.ts`, `screen/end-view.test.ts`, `screen/frame.test.ts` and `games/ghost-run/screen.test.ts` where they pin the old styles or texts.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [x] 6. Phone
  - Add `SNAG_FLASH_OPACITY` to `games/ghost-run/phone/constants.ts` (design.md section 7).
  - In `games/ghost-run/look/phone-style.ts`, build `phoneStyleText` from `phoneKitCss(KIT_COLOURS, FONTS.textStack)` and the Ghost Run block, exactly as in design.md section 7. Remove the old rules. Keep `injectPhoneStyle`.
  - In `games/ghost-run/phone/views.ts`, change `ghostBadge`, `upArrow` and `knot` (design.md section 7); remove `badgeEyes` and its constants.
  - In `games/ghost-run/phone/text.ts`, use the sentence-case texts of design.md section 7.
  - Update `look/phone-style.test.ts`, `phone/views.test.ts`, `phone/text.test.ts` and `games/ghost-run/phone.test.ts`. `phone/flash-limiter.test.ts` must pass unchanged.
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 8.2_

- [x] 7. Checkpoint - ghost run kit look
  - Run `bash .kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run` from the workspace root. All three must pass, with `look/flash.test.ts` and `phone/flash-limiter.test.ts` unchanged.
  - _Requirements: 8.1, 8.2, 8.3, 8.5_

- [ ] 8. Tombstone without cross
  - In `games/ghost-run/screen/draw-hud.ts` `drawTombstone`, remove the cross step (the `moveTo(-12, -56)` ... `lineTo(0, -34)` path and its stroke). Keep every other step, the order and the sizes (design section 4, step 4 removed).
  - In `games/ghost-run/theme.ts`, change the `stoneShade` comment to `// shaded side`.
  - In `games/ghost-run/screen/draw-hud.test.ts`, add one example test: drawing a Tombstone makes no `moveTo(-12, -56)` and no `moveTo(0, -68)` call. Update any test that expected the cross.
  - Then run `npx tsc --noEmit` and `npx vitest --run`; both must pass.
  - _Requirements: 4.7, 4.8_

## Notes

- Sub-agents do not edit this file. The main agent ticks each task with `task_update`, using the full task id (number and title).
- The Chrome look check at 1280 x 720 (and the phone at 390 px) is done by Claude after tasks 4, 5 and 6.
- Use no name from `.kiro/trademarks.txt`.

## Decisions

- The face helper comes in task 3 with the canvas ghosts, so tasks 5 and 6 only call it.
- `drawSnagTint` moves to `snagTint` in task 1, in the same task that changes `red`, so the flash colour never changes between tasks.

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
    { "id": 7, "tasks": ["8"] }
  ]
}
```
