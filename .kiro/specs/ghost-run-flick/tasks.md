# Implementation Plan: ghost-run-flick

## Overview

The plan adds the Flick_Input to the phone controller in five groups. Group 1 adds the tunable numbers (`kit/inputs/flick-constants.ts`). Group 2 builds the pure Flick_Detector (`kit/inputs/flick.ts`) in one step, then tests it on the five recorded sample arrays (`kit/inputs/flick.test.ts`). Group 3 builds the thin wrapper (`kit/inputs/flick-input.ts`) with its ports, tap fallback, 1000 ms sensor wait, stop, error handling and the `devicemotion` mount, then tests it in `kit/inputs/flick-input.test.ts`. Group 4 confirms the existing inputs are unchanged. Group 5 is the final checkpoint.

The detector has no DOM and no timers. The wrapper gets its clock, its timer and its listeners as arguments, so the tests use fake ports. No property-based tests and no fast-check are used, because the requirements name recorded sample arrays and fixed cases. No dependency is added.

The design lists the ports of the wrapper without a timer. Requirement 4.3 needs a timer for the 1000 ms wait, so `FlickInputDeps` also takes `setTimer: Timer`, the type from `kit/outputs/flash.ts`. Task 3.1 adds it.

Each sub-task is its own wave and runs after the wave before it. No task depends on a later wave.

## Tasks

- [x] 1. Tunable numbers
  - [x] 1.1 Create the flick constants (kit/inputs/flick-constants.ts)
    - Create `kit/inputs/flick-constants.ts` with `FLICK_THRESHOLD = 6`, `FLICK_REARM_RATIO = 0.3`, `FLICK_DOWN_SPIKE_RATIO = 0.8`, `FLICK_COOLDOWN_MS = 350`, `FLICK_DOWN_GUARD_MS = 150`, `FLICK_SENSOR_WAIT_MS = 1000` and `FLICK_GRAVITY_TIME_CONSTANT_S = 0.4`, as in the design section "Constants in flick-constants.ts"
    - The file imports nothing and holds no enums
    - Run `vitest --run kit/inputs` to confirm the existing input tests still load
    - _Requirements: 1.1, 1.4, 1.7, 2.1, 3.1, 3.2, 4.3_

- [x] 2. Flick_Detector
  - [x] 2.1 Build the Flick_Detector (kit/inputs/flick.ts)
    - Create `kit/inputs/flick.ts` with the `Vec3` and `FlickState` types, `INITIAL_FLICK` (`armed: true`, all other fields null) and `detectFlick(state, t, reading)` that returns `{ state, flick }`
    - Implement all seven steps of `detectFlick` from the design, in order:
      1. First reading: set the Gravity_Estimate to the reading and return no Flick
      2. Time step: `dt = max(0, (t − lastT) / 1000)` and `alpha = dt / (0.4 + dt)`
      3. Spike: `dot(a − g, g) / |g|` with the gravity from before this reading, and 0 when `|g| = 0`
      4. Gravity update: `g = g + alpha × (a − g)` and `lastT = t`
      5. Down spike: set `lastDownAt = t` when the spike is at or below −4.8
      6. Re-arm: set `armed = true` when the spike is below 1.8
      7. Candidate: when the spike is at least 6 and `armed` is true, set `armed = false`; cancel the candidate when `lastDownAt` is at most 150 ms before `t`, with no cooldown start; otherwise return `flick: false` when `lastFlickAt` is less than 350 ms before `t`; otherwise return `flick: true` and set `lastFlickAt = t`
    - Import the constants from `./flick-constants.ts`; import nothing from `games/`; use no DOM, timer or network
    - Run `tsc --noEmit`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.8, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3_

  - [x] 2.2 Test the Flick_Detector on the five sample arrays (kit/inputs/flick.test.ts)
    - Create `kit/inputs/flick.test.ts` with a helper that feeds one array at 16.7 ms steps (`t = 16.7 × k`) and returns the times of the readings with `flick: true`. Each array uses `x = y = 0`, and `z` is the `accelerationIncludingGravity.z` value
    - Flick array: `k = 0..19`, `z = 9.8`, except `z = 17.8` at `k = 10`. Expect exactly one Flick at 167 ms
    - Sign-flipped flick: the flick array with every x, y and z negated. Expect one Flick at 167 ms
    - Noise array: `k = 0..9`, `z = 9.8 + n_k` with `n = [0.5, −0.8, 1.2, −1.5, 0.9, −0.4, 1.4, −1.1, 0.7, −1.3]`. Expect no Flick
    - Shake array: `k = 0..9`, `z = 9.8`; `k = 10..29`, `z = 34.8` at even `k` and `z = −15.2` at odd `k`. Expect one Flick at 167 ms and no other Flick, so any two Flicks are at least 350 ms apart
    - Put-down array: `k = 0..9`, `z = 9.8`; `k = 10`, `z = −2.2`; `k = 11`, `z = 9.8`; `k = 12`, `z = 17.8`; `k = 13`, `z = 9.8`. Expect no Flick
    - Run `vitest --run kit/inputs/flick.test.ts`
    - _Requirements: 1.5, 1.6, 1.7, 3.4, 5.5_

- [x] 3. Flick_Input wrapper
  - [x] 3.1 Build the Flick_Input wrapper (kit/inputs/flick-input.ts)
    - Create `kit/inputs/flick-input.ts` with the `FlickMode` type (`"flick" | "tap"`), the `FlickInputDeps` type (`grant`, `now`, `setTimer: Timer`, `motion: SensorSource<MotionLike>`, `pageTap`, `setInput`) and the `FlickInput` type (`mode`, `stop()`). Reuse `SensorSource` and `MotionLike` from `tilt-input.ts` and `shake.ts`, and `Timer` from `kit/outputs/flash.ts`
    - Implement `createFlickInput(deps)`:
      - Start: set `jump = 0` and call `setInput([0, modeCode])`, where `modeCode` is 0 for "flick" and 1 for "tap"
      - Tap mode start: choose "tap" when `grant` is "denied" or "not supported", subscribe to no motion source, and count taps from the start
      - Granted: start in "flick" mode, subscribe to `motion`, and call `setTimer(FLICK_SENSOR_WAIT_MS, fn)`. When the timer fires with no valid reading seen, set the mode to "tap" and call `setInput([jump, 1])`. Decide at the timer's firing, not from a clock reading
    - Valid readings: use the `accelerationIncludingGravity` values. Ignore a reading with any non-finite value; it does not count as a valid reading and does not reach the detector. The first valid reading in tap mode sets the mode to "flick" for good, before the detector runs. Feed every valid reading to `detectFlick`
    - Page taps: in tap mode, each `pageTap` callback adds 1 to `jump` and calls `setInput([jump, 1])`. Two taps at the same time count twice. In flick mode, page taps count nothing
    - Flicks: in flick mode, a `flick: true` result adds 1 to `jump` and calls `setInput([jump, 0])`. In tap mode, a Flick from the detector counts nothing
    - Send only when `jump` or the mode changes; the Send_Loop repeats the latest value
    - Stop: `stop()` sets a `stopped` flag, cancels the `motion` listener, the page tap listener and the timer. Every callback checks `stopped` first
    - Error handling: wrap each `setInput` call in try/catch. On a throw, keep the `jump` count so the next call sends the full total
    - Add `mountFlickInput(doc, win, opts)`: set the grant to "not supported" when `DeviceMotionEvent` is missing from `win`, so no motion listener is attached; otherwise create the `devicemotion` listener on `win` as the `motion` port and the `pointerdown` listener on `doc` as the `pageTap` port, and return the `FlickInput`. The mount creates no element, shows no button and makes no permission request
    - Run `tsc --noEmit`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.2, 5.3, 5.4_

  - [x] 3.2 Test the Flick_Input wrapper (kit/inputs/flick-input.test.ts)
    - Create `kit/inputs/flick-input.test.ts` with fake ports: a `pageTap` that records its callback, a `setTimer` that records its callback, a `motion` source that records its callback, a `setInput` that records each array, and a fake `win` and `doc` for the mount
    - Tap-mode start: with grant "denied" and with "not supported", the mode is "tap", `setInput` is first called with `[0, 1]`, no `motion` subscription is made, and each tap gives `[n, 1]`. Two taps at the same time count 2. The counter only grows across the recorded calls
    - Granted, no reading: the mode is "flick" at 999 ms and "tap" at 1000 ms, and taps then count
    - Valid reading before 1000 ms: the mode stays "flick" and the timer does nothing
    - Switch to flick mode: after a switch from tap mode, later taps count nothing and the value stays at its last value
    - Non-finite reading: neither starts a valid reading nor reaches the detector
    - Flick count: a flick sample array fed as motion gives `jump` 1 with mode code 0
    - Stop: after `stop()`, later taps and readings count nothing, `setInput` is not called again, and each fake cancel function has been called once
    - Error handling: a `setInput` that throws once leaves the count, and the next call sends the full total (for example `[3, 1]` after three taps where the second call threw). The sent values never decrease
    - Mount: without `DeviceMotionEvent` the mode is "tap" and no `devicemotion` listener is added; with the grant "denied" no listener is added; with the grant "granted" a `devicemotion` listener is added to `win`; `stop()` removes that listener and the `pointerdown` listener; no `requestPermission` function is called
    - Run `vitest --run kit/inputs/flick-input.test.ts`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.2, 5.3, 5.4_

- [ ] 4. Regression and checks
  - [ ] 4.1 Confirm the existing inputs are unchanged
    - Check that `kit/inputs/shake.ts`, `shake-input.ts`, `tilt-input.ts`, `tilt.ts`, `tap-input.ts`, `events.ts` and `input-mode.ts` and their test files have no diff from the commit before this feature
    - Run `vitest --run kit/inputs/shake kit/inputs/tilt kit/inputs/tap` and check that every existing test passes without any change, including the shake patterns in `kit/inputs/shake.test.ts`
    - Run `tsc --noEmit`
    - _Requirements: 5.5, 5.6_

- [ ] 5. Checkpoint - Flick_Input complete
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- None of the sub-tasks is optional. The acceptance criteria for the detector are the recorded sample array tests, so they are required.
- Each task references specific requirements for traceability.
- The Flick_Input does not change `events.ts`, `input-mode.ts` or any existing input. Those files are only read in the regression task.
- Game specs and the game-spec checker are out of scope, because `kit/game-spec/` does not exist. Task 4.1 does not add a spec entry.
- The tuning of the constants on real phones is not a coding task, so it is not in this plan.
- Imports between relative modules use the `.ts` extension, as `tech.md` requires.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["3.1"] },
    { "id": 4, "tasks": ["3.2"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["5"] }
  ]
}
```
