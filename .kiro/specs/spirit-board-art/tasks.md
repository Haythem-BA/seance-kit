# Implementation Plan: spirit-board-art

## Overview

Four build tasks and a checkpoint. Task 1 adds the loader and passes `art` through the Screen. Tasks 2-4 swap the pieces, keeping the Fallback. The SVG files are already in `clients/public/art/spirit-board/`; do not edit them. No property-based tests. Claude checks the look in Chrome after each task.

## Tasks

- [x] 1. Art loader
  - Create `games/spirit-board/screen/art.ts` (`SpiritBoardArt`, `ART_FILES`, `loadSpiritBoardArt`) using the existing `loadPicture` way (`new ImageCtor()`, `decode()`); resolves `null` on any failure, never throws
  - In `games/spirit-board/screen.ts`: start the load once at mount; keep `art: SpiritBoardArt | null`; pass it as a new last argument to `drawBoard`, `drawPlanchette`, `drawHeart`, `drawCandle`, `drawEnds` and `drawRoom` (they accept and ignore it in this task; `drawRoom` passes it to the lobby candle)
  - Create `art.test.ts` (design.md "Testing", first bullet); update test callers to pass `null`. Change no other code
  - Run `vitest --run games/spirit-board` and `tsc --noEmit`
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 2. Board and Planchette
  - `draw-board.ts`: with art, shadow rect as today, then `drawImage(art.board, 0, 0, 1000, 600)` in Board units; skip wood, brass border, divider, moon mark. Cracks, letters, shade unchanged
  - `draw-planchette.ts`: with art, `drawImage(art.planchette, -66, -56.4, 132, 173.4)` inside the existing transforms; skip body, arrow, glass tint, highlight, ring
  - Add art tests (design.md "Testing")
  - Run `vitest --run games/spirit-board` and `tsc --noEmit`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 6.3, 6.4_

- [ ] 3. Heart and Ghost_Figure
  - `draw-heart.ts`: with art and not Lost (same Lost check as today), code glow, then `drawImage(art.heart, -55, -49.4, 110, 98.8)`; no heart path, no highlight. Lost: Fallback
  - `look/look.ts`: Heart_Button background and `color: transparent` as in design.md; update the pinned strings in `look/look.test.ts`
  - `draw-ends.ts` `drawGhostFigure`: with art, halo as today, then `drawImage(art.ghost, box.x, box.y + 86.67·k, 150·k, 166.67·k)` with today's opacity and rise; no code sheet or face. `drawScare` unchanged
  - Add art tests
  - Run `vitest --run games/spirit-board` and `tsc --noEmit`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 5.1, 5.2, 6.3, 6.4_

- [ ] 4. Candle
  - `draw-candle.ts`: with art, draw the Candle_Body in three slices (design.md "Candle_Body slices") instead of `drawWax`; when lit, draw the Candle_Flame (design.md table) instead of the flame layers, with today's sway, squash, size and flame level as `globalAlpha`
  - Glow, smoke, ember, cost text unchanged and in the same order. The lobby candle uses the same code
  - Add candle tests (full wax 3 slices; stub 2 slices, top at the wick)
  - Run `vitest --run games/spirit-board` and `tsc --noEmit`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 6.3, 6.4_

- [ ] 5. Checkpoint - spirit-board-art complete
  - Run `.kiro/hooks/check.sh`, `tsc --noEmit` and `vitest --run`; all pass
  - Confirm `look/flash-guard.ts`, `look/flash-guard.test.ts` and `screen/scene-layout.ts` are unchanged
  - _Requirements: 6.1, 6.2_

## Notes

- Sub-agents do not edit tasks.md. The main agent ticks each task with `task_update` using the full task id (number plus title).
- Claude checks the look in Chrome after each task and fixes small placement issues.
- Do not edit the SVG files.

## Decisions

- No moon in the room (user, 2026-11-26). The board picture has its own sun and moon.
- Phone heart: picture inside the round button (user, 2026-11-26).
- Win ghost: the same ghost picture as Ghost Run (user, 2026-11-26).
- Glows stay code: they are counted by the flash model.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5"] }
  ]
}
```
