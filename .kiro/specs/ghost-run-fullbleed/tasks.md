# Implementation Plan: ghost-run-fullbleed

## Overview

Two build tasks and a checkpoint. Task 1 makes the canvas full window and adds `viewRect`; the Backdrop is not changed yet. Task 2 draws the Backdrop over the whole View_Rect. No property-based tests. Claude checks the look in Chrome after the run.

## Tasks

- [x] 1. View_Rect and full-window canvas
  - In `games/ghost-run/screen/stage.ts`: add `ViewRect` and `viewRect(innerWidth, innerHeight)` as in design.md
  - In `games/ghost-run/screen.ts`: `fitCanvas` sizes the canvas to the window at left 0, top 0 (pixel size from the device pixel ratio); keep `fit` and `view` in variables; `frame` sets the transform as in design.md; pass `view` as a new last argument to `drawBackdrop` (it accepts and ignores it in this task)
  - Add the `viewRect` tests to `stage.test.ts` and the canvas size test to `screen.test.ts`
  - Do not change `drawSnagTint` or any other draw code
  - Run `vitest --run games/ghost-run` and `tsc --noEmit`
  - _Requirements: 1.1, 1.2, 1.3, 3.1_

- [ ] 2. Backdrop fills the window
  - In `games/ghost-run/screen/draw-scene.ts`: add the optional last argument `view?: ViewRect` to `drawBackdrop`; sky, stars, hills, ground, pads and ground line cover the View_Rect as in design.md; moon and shadows unchanged
  - Add the wide and tall View_Rect tests and the "no view = today" test to `draw-scene.test.ts`
  - Run `vitest --run games/ghost-run` and `tsc --noEmit`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 3.2, 3.3_

- [ ] 3. Checkpoint - ghost-run-fullbleed complete
  - Run `.kiro/hooks/check.sh`, `tsc --noEmit` and `vitest --run`; all pass
  - Confirm `games/ghost-run/look/flash.test.ts` is unchanged
  - _Requirements: 3.1, 3.2_

## Notes

- Sub-agents do not edit tasks.md. The main agent ticks each task with `task_update` using the full task id (number plus title).
- Claude checks the look in Chrome (wide, tall and 16:9 windows) and fixes small placement issues.

## Decisions

- Full screen by extending the background, not by zooming (user, 2026-11-26): no part of the play area is cropped.
- The Snag_Tint stays on the Scene rectangle so the flash area does not grow.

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
