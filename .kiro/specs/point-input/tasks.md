# Implementation Plan: point-input

## Overview

The plan has one build group and a checkpoint. Task 1.1 adds the pure maths and task 1.2 adds the Point_Input on top of it. Task 1.3 is an optional property test and is skipped unless the user asks for it.

Each task runs in its own sub-agent (`run-task-groups.md`). After each task, the PostTaskExec hook runs `.kiro/hooks/check.sh` and commits only when every check passes. Each task leaves the repo compiling with all tests green.

All code follows the steering: no enums, namespaces or parameter properties; `import type` for type-only imports; relative imports end in `.ts`; unit tests sit next to the code.

## Tasks

- [x] 1. Point_Input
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

  - [x] 1.2 Add the Point_Input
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

- [x] 2. Checkpoint - point input
  - Run `npx tsc --noEmit`, `npx vitest --run` and `bash .kiro/hooks/check.sh`. Ensure all of them pass. If one fails, stop and report which one and why.

- [x] 3. Smooth control
  - [x] 3.1 Add the soft Dead_Zone, the Gain and the Rate_Filter maths
    - In `kit/inputs/point.ts`: add the new constants, the `RateFilterState` type, `pointGain` and `rateFilterStep`; change `deadZone` to the soft one and `pointStep` to use the Gain, all as in the design section "`kit/inputs/point.ts`". The file stays pure.
    - Update `kit/inputs/point.test.ts` (the old 1.1 and 1.2 examples change):
      - `pointStep(CENTER_VALUE, 42, 0, 1, 1)` gives `[0, 0.5]` (g 40, Gain 0.8, clamped) (1.1)
      - `pointStep(CENTER_VALUE, -12, 7, 0.1, 1)` gives about `[0.5128, 0.5128]` (g -10, b 5, Gain 0.5118) (1.1, 6.4)
      - `deadZone`: 1.9 and 2 give 0, 5 gives 3, -5 gives -3, NaN gives 0; `pointStep` with rates 2 and -2 returns the same `p` (1.2)
      - `pointGain`: 5 gives 0.5, 65 gives 1.05, 200 gives 1.6, NaN gives 0.5 (6.3)
      - `rateFilterStep`: state `null` gives the raw rate; dt 0 keeps the state; a constant rate stays the same; a jump from 0 to 100 with dt 1/60 gives a value above 0 and below 100, and a bigger share of the jump than a jump from 0 to 1 (6.1, 6.2)
      - keep the clamp, motionDt, speed and dragStep tests
    - _Requirements: 1.1, 1.2, 6.1, 6.2, 6.3, 6.4, 5.1_

  - [x] 3.2 Use the Rate_Filter in the Point_Input
    - In `kit/inputs/point-input.ts`: keep two filter states, run `rateFilterStep` on `gamma` and `beta` before `pointStep`, as in the design section "`kit/inputs/point-input.ts`". A skipped event, `center`, `setSpeed` and `drag` do not touch the filter states.
    - Update `kit/inputs/point-input.test.ts` so the old move tests pass with the new maths, and add:
      - one reading of 30 deg/s after ten readings of 0 (20 ms apart) moves the dot less than `pointStep` with the raw 30 would (6.1)
      - a skipped event between two readings gives the same move as without it (6.5)
    - _Requirements: 6.1, 6.2, 6.5_

  - [ ]* 3.3 Add a property test for the Gain and the Rate_Filter
    - In `kit/inputs/point.test.ts`, with fast-check: `pointGain` stays in 0.5..1.6 and never gets smaller as the size grows; the filtered rate stays between the old filtered rate and the new raw rate.
    - _Requirements: 6.1, 6.3_

- [x] 4. Checkpoint - smooth control
  - Run `npx tsc --noEmit`, `npx vitest --run` and `bash .kiro/hooks/check.sh`. Ensure all of them pass. If one fails, stop and report which one and why.


- [x] 5. Aim pointing
  - [x] 5.1 Add the Aim maths
    - In `kit/inputs/point.ts`: add the Aim types, constants and functions of the design section "`kit/inputs/point.ts`". Do not remove the rate maths yet (`point-input.ts` still uses it until task 5.2). The file stays pure.
    - Add tests to `kit/inputs/point.test.ts` with the examples of the design table rows 1.1 to 1.4.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 5.1_

  - [x] 5.2 Read deviceorientation in the Point_Input
    - In `kit/inputs/point.ts`: remove the rate maths listed in the design section "`kit/inputs/point.ts`", and their tests in `kit/inputs/point.test.ts`. Keep the clamp, speed, `dragStep` and Aim tests.
    - In `kit/inputs/point-input.ts`: the `orientation` dep, `AimLike`, the Reference and the reading handler, `center()` and `mountPointInput` as in the design section "`kit/inputs/point-input.ts`". The `PointInput` type stays the same.
    - Rewrite `kit/inputs/point-input.test.ts` with a fake orientation source, using the design table rows 1.5 to 4.6.
    - In `games/haunted-canvas/phone.test.ts`, change only the "calls center" test: dispatch two `deviceorientation` events (`alpha 0, beta 90, gamma 0`, then `alpha -30, beta 90, gamma 0`) instead of the `devicemotion` one, so the dot moves before Center. Change nothing else in the game.
    - _Requirements: 1.5, 2.2, 2.3, 2.4, 3.1, 3.2, 3.3, 3.4, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.2, 5.3_

  - [ ]* 5.3 Add a property test for the Aim maths
    - In `kit/inputs/point.test.ts`, with fast-check: `wrapDeg` stays in -180..180; `aimTarget` and `smoothStep` keep both numbers in 0..1; `pickAxis` picks the smaller `|pitch|`.
    - _Requirements: 1.2, 1.3, 1.4_

- [x] 6. Checkpoint - aim pointing
  - Run `npx tsc --noEmit`, `npx vitest --run` and `bash .kiro/hooks/check.sh`. Ensure all of them pass. If one fails, stop and report which one and why.

## Decisions

- **One build group, two build tasks, one optional task, one checkpoint.** The maths and the input are small, so they stay in one group.
- **No tasks.meta.json.** Kiro writes it when it runs property tests. The only property test is optional.
- **Group 3 added on 2026-11-23** after the first phone test: the dot was hard to control. Two build tasks, one optional, one checkpoint.
- **Group 5 added on 2026-11-23** after the Aim spike felt "smooth and easy to control". It replaces the rate maths of groups 1 and 3.
- **No phone check in the tasks.** The real-phone feel is checked in Haunted Canvas, the first game that uses the Point_Input.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"]},
    { "id": 1, "tasks": ["1.2"]},
    { "id": 2, "tasks": ["2"]},
    { "id": 3, "tasks": ["3.1"]},
    { "id": 4, "tasks": ["3.2"]},
    { "id": 5, "tasks": ["4"]},
    { "id": 6, "tasks": ["5.1"]},
    { "id": 7, "tasks": ["5.2"]},
    { "id": 8, "tasks": ["6"]}
  ]
}
```
