# Implementation Plan: ghost-run-end-art

## Overview

One build task and a checkpoint. Claude checks the look in Chrome after the run (Lost and Escaped screens) and tunes small offsets.

## Tasks

- [ ] 1. End screen pictures
  - In `games/ghost-run/screen/end-view.ts`: add the `art: GhostRunArt | null` third argument to `update`; add `pictureNode`; with art, `ghostGroup` draws the ghost picture instead of `ghostFaceSvg`; `lostArt` draws the ghosts then the Shroud_Body picture and no code Shroud or hands; `escapedArt` draws the Gate picture in place of the four gate paths. With `null`, build what is built today
  - In `games/ghost-run/screen.ts`: pass `art` to `end.update`
  - Update existing end view test calls to pass `null`; add the fake Art_Set tests from design.md "Testing"
  - Run `vitest --run games/ghost-run` and `tsc --noEmit`
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 3.1, 3.2, 4.1, 4.2_

- [ ] 2. Checkpoint - ghost-run-end-art complete
  - Run `.kiro/hooks/check.sh`, `tsc --noEmit` and `vitest --run`; all pass
  - _Requirements: 4.1_

## Notes

- Sub-agents do not edit tasks.md. The main agent ticks each task with `task_update` using the full task id (number plus title).
- Do not edit the SVG files. The lobby seat ghosts are not part of this spec.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] }
  ]
}
```
