# Implementation Plan: point-input

## Overview

The plan has one build group and a checkpoint. Task 1.1 adds the pure maths and task 1.2 adds the Point_Input on top of it. Task 1.3 is an optional property test and is skipped unless the user asks for it.

Each task runs in its own sub-agent (`run-task-groups.md`). After each task, the PostTaskExec hook runs `.kiro/hooks/check.sh` and commits only when every check passes. Each task leaves the repo compiling with all tests green.

All code follows the steering: no enums, namespaces or parameter properties; `import type` for type-only imports; relative imports end in `.ts`; unit tests sit next to the code.

## Tasks

- [ ] 1. Point_Input
  - [x] 1.1 Add the Point maths
    - Create `kit/inputs/point.ts` with the types, constants and functions of the design section "`kit/inputs/point.ts`". Use the numbers of the design section "iPhone facts" exactly. The file is pure: no DOM, no clock, no global.
    - `pointStep` and `dragStep` return the same `p` object when nothing moves.
    - Test in `kit/inputs/point.test.ts`:
      - the two `pointStep` examples of the design table (1.1)
      - rates of size 1.9 do not move the dot (1.2)
      - big moves clamp to 0 and 1 (1.3)
      - `motionDt`: null gives 1/60, a 500 ms gap gives 0.1, a 20 ms gap gives 0.02 (1.5)
      - `SPEED_FACTORS` is 0.5, 1, 2 and `isSpeedSetting("turbo")` is false (2.1, 2.3)
      - `dragStep(…, 10, 0, 100, 100, 1)` moves x by 0.1; a 0-wide pad moves nothing (4.5)
    - _Requirements: 1.1, 1.2, 1.3, 1.5, 2.1, 2.3, 4.5, 5.1_

  - [ ] 1.2 Add the Point_Input
    - Create `kit/inputs/point-input.ts` with `createPointInput(deps)` and `mountPointInput(win, opts)`, as in the design section "`kit/inputs/point-input.ts`". Reuse `SENSOR_WAIT_MS` and `InputMode` from `input-mode.ts` and the `SensorSource` type from `tilt-input.ts`. Read `kit/inputs/tilt-input.ts` first and follow its shape (timer clamp, `stopped` flag).
    - Do not call `requestPermission`. Do not change `clients/phone/start-tap.ts` or any game.
    - Test in `kit/inputs/point-input.test.ts`, with a fake motion source, a fake clock and a fake timer:
      - events with no `rotationRate`, a null `beta` or a NaN `gamma` give no `onPoint` call (1.4)
      - two readings 20 ms apart move by the 0.02 s step (1.5)
      - start value is `[0.5, 0.5]` and speed `"normal"`; `center()` calls `onPoint([0.5, 0.5])` (2.1, 3.1, 3.2)
      - `setSpeed("fast")` doubles the next move and keeps the value; a bad value is ignored; `drag` uses the factor (2.2, 2.3, 2.4)
      - no reading in 1000 ms gives `"fallback-listening"` and an `onMode` call; a later reading gives `"sensor"` (4.3)
      - grant `"denied"` gives `"fallback-only"`, one `onMode` call and no subscription (4.4)
      - after `stop()`, readings, `drag` and `center` change nothing and the source is cancelled (4.6)
    - _Requirements: 1.4, 1.5, 2.1, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.2, 5.3_

  - [ ]* 1.3 Add a property test for the Point maths
    - In `kit/inputs/point.test.ts`, with fast-check: any list of readings keeps both numbers in 0..1, and readings with both rates below the Dead_Zone never move the dot.
    - _Requirements: 1.2, 1.3_

- [ ] 2. Checkpoint - point input
  - Run `npx tsc --noEmit`, `npx vitest --run` and `bash .kiro/hooks/check.sh`. Ensure all of them pass. If one fails, stop and report which one and why.

## Decisions

- **One build group, two build tasks, one optional task, one checkpoint.** The maths and the input are small, so they stay in one group.
- **No tasks.meta.json.** Kiro writes it when it runs property tests. The only property test is optional.
- **No phone check in the tasks.** The real-phone feel is checked in Haunted Canvas, the first game that uses the Point_Input.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"]},
    { "id": 1, "tasks": ["1.2"]},
    { "id": 2, "tasks": ["2"]}
  ]
}
```
