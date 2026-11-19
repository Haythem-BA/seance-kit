# Implementation Plan: ghost-run-feel

## Overview

The plan has five build tasks, then a checkpoint. The build tasks follow the brief's order, which differs from the requirement numbers: the jump window (requirement 5), the lobby stars (1), the badge eyes (2), the Screen hop (4), and the flick feedback (3). Each task names its requirements. Each build task leaves the repo compiling with its tests passing.

The design has no property-based tests, so none are added. Every criterion is covered by a fixed example test. The flash limit has one safety example test. No optional tasks or sub-tasks are listed.

## Tasks

- [x] 1. Widen the jump window to 0.45 s
  - In `games/ghost-run/constants.ts`, set `JUMP_WINDOW_S` to 0.45 and `PHANTOM_ERROR_S` to 0.6 (same Phantom miss share: 0.4/0.3 = 0.6/0.45). Change no other constant; update the matching constants.test.ts assertion and the phantom.test.ts seeds and expected values.
  - In `games/ghost-run/constants.test.ts`, change the assertion for `JUMP_WINDOW_S` from 0.3 to 0.45.
  - In `games/ghost-run/rules/step.test.ts`, change `CLOSE_10_3_T0` from 8.95 to 8.8, so the close still happens at 10.3 s.
  - Do not change `rules/wave.ts` or `screen/frame.ts`. They already read the constant.
  - Run `npx vitest --run`. For each other failing test under `games/ghost-run/` or `tests/` that depends on the wider window, change only its expected values so it passes with 0.45. Do not change the expected Outcome of any whole-round test.
  - If `games/ghost-run/screen/draw-ghosts.test.ts` has a comment that names 0.3, update the comment to 0.45.
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 2. Remove the stars from the Screen lobby
  - In `games/ghost-run/screen/lobby-view.ts`, delete the `STARS` list and the loop that draws it. Keep `RULE_Y` and every other drawing call.
  - In `games/ghost-run/screen/lobby-view.test.ts`, change any assertion that expects stars so it expects none. Keep the other assertions.
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [x] 3. Add eyes to the Phone ghost badge
  - In `games/ghost-run/phone/views.ts`, make `ghostBadge(doc, fill)` append one `g` element after the body path. The `g` holds two ink circles and four linen dots:
    - ink circles: radius 5.6, centred at (21, 29) and (39, 29);
    - linen dots: radius 1, two on each ink circle, at 1.7 units to the left and to the right of its centre, at y = 29, in the order `drawEyes` uses.
  - Use the same numbers as `drawEyes` in `games/ghost-run/screen/draw-ghosts.ts`. Use the same geometry for every seat colour.
  - In `games/ghost-run/phone/views.test.ts`, add one example test. It records the drawing calls of `ghostBadge()`, using the element stubs that file already uses, and checks the two ink circles and four linen dots at the positions above.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 4. Make each ghost hop on the Screen when its player jumps
  - In `games/ghost-run/host/round-host.ts`, keep a `lastJump` value per seat, starting as null. Reset it in `deal()`. When the Host counts a Jump from a human Phone, set `lastJump[k]` to the round time of that Receive_Time (`state.time`). Phantom jumps do not set it (see Decisions). Read `lastJump` nowhere in the rules or scoring.
  - Add `lastJump: readonly (number | null)[]` to `HostView`, one entry per seat.
  - Add the new field to every fake `HostView` in the tests. `npx tsc --noEmit` lists them.
  - In `games/ghost-run/host/round-host.test.ts`, add one example test. A counted Jump of ghost 2 with no Credit sets `lastJump[2]`. The test also checks that the Credit, snag, distance and `round-end` values equal the values the existing test for that scenario expects.
  - In `games/ghost-run/look/motion.ts`, add `export const HOP_S = 0.25;` next to `JUMP_LIFT_PX`.
  - In `games/ghost-run/screen/draw-ghosts.ts`:
    - add optional `lastJump?: readonly (number | null)[]` to `GhostScene`;
    - add an exported `hopLift(scene, k)`. It returns 0 when `lastJump[k]` is null, or when the time since it is negative or at least `HOP_S`. Otherwise it returns `JUMP_LIFT_PX * Math.sin(Math.PI * elapsed / HOP_S)`;
    - in `ghostPoses`, a `"none"` state uses `hopLift`, a `"jump"` state keeps the rules lift, and a `"snag"` state uses 0.
  - In `games/ghost-run/screen.ts`, pass `view.lastJump` into the scene where the scene is built.
  - In `games/ghost-run/screen/draw-ghosts.test.ts`, add one example test. Ghost 2 is lifted 0.1 s after a counted Jump, and not lifted 0.3 s after it. Add a second example that a snagged ghost is not lifted.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_

- [x] 5. Flick feedback on the Phone, with a flash limit
  - In `kit/inputs/flick-input.ts`, add an optional `onFlick?: () => void` to `FlickInputDeps`. Call it once per counted Jump, after the Jump is added to the count and `send()` has run. Call it from the tap handler, and from the motion handler when the detector reports a flick. With no `onFlick`, behaviour does not change.
  - In `kit/inputs/flick-input.test.ts`, add example tests:
    - `onFlick` runs once per tap;
    - `onFlick` runs once per flick motion;
    - `onFlick` runs after `setInput` has the new count;
    - with no `onFlick`, the sent counts are the same as before.
  - In `games/ghost-run/phone/constants.ts`, add `FLASH_LIMIT = 3`, `FLASH_WINDOW_MS = 1000`, and `FLICK_FLASH_MS = 120`. This file imports nothing.
  - Create `games/ghost-run/phone/flash-limiter.ts`. It exports `createFlashLimiter()`, which returns `{ allow(nowMs) }`. It keeps the start times of the flashes it allowed. On each call it drops start times at least `FLASH_WINDOW_MS` old. If fewer than `FLASH_LIMIT` start times remain, it records `nowMs` and returns true. Otherwise it returns false.
  - Create `games/ghost-run/phone/flash-limiter.test.ts` with:
    - example tests: a fresh limiter allows a flash; a fourth call within 1 s is refused; a call exactly 1 s after the first allowed flash is allowed. Drive them with plain numbers as a fake clock;
    - the safety test: feed 30 calls at 0, 50, 100, ... 1450 ms. For every window `[t, t + 1000)` that starts at an allowed flash, count the allowed flashes in it, and check that the count is no more than 3.
  - In `games/ghost-run/phone.ts`:
    - add `audio: Pick<AudioOut, "isRunning" | "play">` to `GhostRunPhoneParts`. `clients/phone/shell.ts` already passes `audio`;
    - pass an `onFlick` handler to `mountFlickInput`;
    - in that handler, play `TAP_SOUND` on every flick, inside a try/catch, and only if the audio is running;
    - then, if a `.ghost-badge` element exists and `limiter.allow(now)` returns true, set its style filter to `brightness(1.6)` and clear it after `FLICK_FLASH_MS`. Use the clock and timer ports that the phone parts already provide. If they have no clock port, use `performance.now()`.
    - Do not use `parts.signal` for this flash.
  - If `npx tsc --noEmit` shows test fixtures for `GhostRunPhoneParts` without `audio`, add `audio` to them.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [ ] 6. Checkpoint
  - Run `npx tsc --noEmit` from the workspace root. It must exit with code 0.
  - Run `npx vitest --run` from the workspace root, in single-run mode. It must exit with code 0. Do not use watch mode.
  - If either command fails, fix the cause in the files changed by tasks 1 to 5, then run both commands again.
  - _Requirements: 3.7, 4.7, 5.5_

## Notes

- No property-based tests are added, because the design has no Correctness Properties section.
- Tests are example tests only. The flash safety test is the only test that loops over many inputs.
- The flash limiter tests use plain numbers as a fake clock, so they need no DOM and no timers.
- Run tests with `npx vitest --run` only.

## Decisions

- **Task order follows the brief.** The jump window comes first, then the lobby stars, badge eyes, Screen hop and flick feedback. Each task names its requirement numbers.
- **Hop only for human Jumps.** Requirement 4.1 says the Host records every counted Jump. The design records only human Phone Jumps, because phantom jumps are not flicks. This departs from the wording of 4.1, so the user should confirm it. If phantoms should hop too, task 4 drops the human-only condition.
- **Limiter allows 3 flashes per window.** Requirement 3.5 says the Phone skips a flash after 3 flashes in the last 1 s, so 3 are allowed. The design text says "four allowed flashes", which conflicts with 3.5 and with `FLASH_LIMIT = 3`. This task follows 3.5.
- **Sound on every flick.** The limit applies to flashes only (requirement 3.5).
- **Flash on the ghost badge, not the screen.** `parts.signal` flashes the whole screen on each call, which would break the limit. The badge flash keeps the limit.
- **Window change widens the visual jump arc too.** `screen/frame.ts` reads `JUMP_WINDOW_S` for the jump arc and snag start. They widen with the constant. This is a side effect of requirement 5.1, so the user should know.
- **Other files outside the named list.** Task 4 edits `screen.ts`, `look/motion.ts`, and `host/round-host.ts`. Task 5 adds `phone/constants.ts`, `phone/flash-limiter.ts`, and `phone.ts` changes. Each supports a named criterion. The user should know about them.
- **Existing tests change only on failure.** A test that depends on 0.3 changes only when it fails under 0.45. Its expected values change, and its expected Outcome does not.
- **Hop is not drawn while snagged.** The snag pose already shows the lean, so a hop there would hide it (design decision, requirement 4.5).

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
