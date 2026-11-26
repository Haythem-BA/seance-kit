# Implementation Plan: ghost-run-art

## Overview

Four build tasks and a checkpoint. Task 1 adds the loader and passes `art` (still unused) through the Screen. Tasks 2-4 each swap a group of pieces, keeping the Fallback. The SVG files are already in `clients/public/art/ghost-run/`; do not edit them. No property-based tests. Claude checks the look in Chrome after each task.

## Tasks

- [x] 1. Art loader
  - Add `ART_GHOST_SOURCE_FILL = "#FFF8EC"` to `games/ghost-run/theme.ts` as its own export (not in `PALETTE`)
  - Create `games/ghost-run/screen/art.ts` with `GhostRunArt`, `ArtDeps`, `tintGhostSvg`, `loadGhostRunArt` as in design.md (8 URLs under `/art/ghost-run/`; ghosts tinted with `SEAT_COLOURS` in order; resolves `null` on any failure, never throws)
  - In `games/ghost-run/screen.ts`: start the load once at mount with `Image` and `fetch`; keep `art: GhostRunArt | null`; pass it to `drawBackdrop`, `drawBigShroud`, `drawGhosts`, `drawObstacles`, `drawHud` as a new last argument (the draw functions accept and ignore it in this task)
  - Create `games/ghost-run/screen/art.test.ts` (tests in design.md "Testing", first bullet)
  - Update existing callers in tests to pass `null`. Change no other code
  - Run `vitest --run games/ghost-run` and `tsc --noEmit`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 2. Ghosts and two-hand Rope
  - In `games/ghost-run/screen/draw-ghosts.ts`: replace `handX/handY` in `GhostPose` with `leftHandX/leftHandY/rightHandX/rightHandY` from `HAND_LEFT`/`HAND_RIGHT` (design.md "Hand_Points"); remove `HAND_DROP_PX`/`HAND_OFFSET_Y`
  - `drawBody`: with art, `drawImage(art.ghosts[k], -4.12, -1.67, 67.81, 75.35)` inside the existing transform instead of body/face/highlight; without art, as today
  - `tracePath`/`drawThread`: one sub-path per neighbour pair, left hand of the right ghost to right hand of the left ghost; knots on those hands only (design.md "Rope")
  - Name tags, shadows, motion unchanged
  - Update `draw-ghosts.test.ts` tests that read `handX/handY`; add the art and Rope tests from design.md
  - Run `vitest --run games/ghost-run` and `tsc --noEmit`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 5.3, 5.4_

- [x] 3. Moon, Tombstone, Gate and Gate_Icon
  - `draw-scene.ts` `drawMoon`: with art, halos as today then `drawImage(art.moon, 823.6, 101.6, 96.7, 96.7)`; no disc, face, craters
  - `draw-hud.ts` `drawTombstone`: with art, `drawImage(art.tombstone, -40.88, -88, 81.75, 96.66)` inside `translate(x, 444)`
  - `draw-hud.ts` `drawGate`: with art, glow discs as today then `drawImage(art.gate, -43.86, -108, 87.72, 108.94)`; no code arch, opening, moon arc or base line
  - `draw-hud.ts` `drawGateIcon`: with art, `drawImage(art.gateIcon, 760.89, 20.61, 32.21, 38.77)`
  - Add the art tests from design.md to `draw-scene.test.ts` and `draw-hud.test.ts`; old tests stay on `null`
  - Run `vitest --run games/ghost-run` and `tsc --noEmit`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 5.3, 5.4_

- [x] 4. Big_Shroud and Mini_Shroud
  - `draw-shroud.ts` `drawBigShroud`: with art, lower arm, upper arm, then body, boxes from design.md (arm width `tipX - x`, `tipX = handTipX(gap)`); no code body, face or arm strokes
  - `drawMiniShroud`: with art, `drawImage(art.shroudBody, 275, 24.05, 30, 27.9)`
  - Add the art tests to `draw-shroud.test.ts` (arm width changes with gap: gap 0 and gap 20)
  - Run `vitest --run games/ghost-run` and `tsc --noEmit`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 5.3, 5.4_

- [ ] 5. Checkpoint - ghost-run-art complete
  - Run `.kiro/hooks/check.sh`, `tsc --noEmit` and `vitest --run`; all pass
  - Confirm `games/ghost-run/look/flash.test.ts` is unchanged
  - _Requirements: 5.1, 5.2_

## Notes

- Sub-agents do not edit tasks.md. The main agent ticks each task with `task_update` using the full task id (number plus title).
- Claude checks the look in Chrome after each task and fixes small placement issues.
- Do not edit the SVG files.

## Decisions

- Ghost art is the same ghost as Spirit Board's win ghost, but each game keeps its own copy (no shared look code).
- Rope goes hand to hand (user, 2026-11-26). The Mini_Shroud has no arms.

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
