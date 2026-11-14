# Implementation Plan: controller

## Overview

The plan builds the phone controller bottom-up in TypeScript, one small commit per task. It starts with the Pure_Controller_Files in `kit/inputs/` and the import rules for them, then the outputs in `kit/outputs/`, then the input cores, then the Phone_Client (start tap, Upright_Note, Demo_Controller) and the Screen_Client Debug_Controls. A real-phone check follows right after both clients are wired. Phantoms and the `tests/` end-to-end tests come after it: they do not touch the phone UI, and the import rule they need already lands in task 1.14.

After each task the PostTaskExec hook (`.kiro/hooks/auto-commit.sh`) runs `.kiro/hooks/check.sh` (exact dependency versions, `kit/` does not import `games/`, no trademarked names, `tsc --noEmit`, `vitest --run`) and commits only if every check passes. So every task leaves the repo compiling with all tests green, and no task leaves a broken import or a failing test for a later one:

- Moving `Grant` (1.1) updates every file that imports it in the same task.
- The new `startTap` shape (7.1) updates `start-tap.test.ts` and `main.ts` in the same task.
- Deleting `test-pad.ts` and `test-pad.test.ts` (7.4) happens in the task that stops `main.ts` importing them.
- The `phantoms/` import rule (1.14) changes before the first `phantoms/` import of `kit/inputs/` (11.1).

All code follows the steering and the design: no enums, namespaces or parameter properties; `import type` for types; relative imports end in `.ts`; unit tests sit next to the code; non-pure files in `kit/inputs/` and `kit/outputs/` touch no global at module load. Every property test uses fast-check with `{ numRuns: 100 }` or more and a `// Feature: controller, Property N: <title>` comment.

## Tasks

- [x] 1. Pure input rules (`kit/inputs`)
  - [x] 1.1 Move Grant to kit/inputs/input-mode.ts and add the fallback decision
    - Create `kit/inputs/input-mode.ts` with `Grant`, `InputMode`, `SENSOR_WAIT_MS = 1000` and `inputMode(grant, firstReadingAt, now)` as in the design section "Shared port types"
    - `clients/phone/start-tap.ts`: remove the `Grant` definition, add `import type { Grant } from "../../kit/inputs/input-mode.ts"`, no re-export
    - `clients/phone/main.ts` and `clients/phone/test-pad.ts`: import `Grant` from `../../kit/inputs/input-mode.ts` instead of `./start-tap.ts` (test-pad.ts still exists until 7.4)
    - `kit/inputs/input-mode.test.ts`: the fallback-decision examples of Requirement 13.3, run once for the tilt use and once for the shake use: "denied" and "not supported" at 0, 1000 and later ms with and without a reading; first reading at 999 ms; no reading at 999 and 1000 ms; first reading at exactly 1000 ms; first reading at 5000 ms checked at 1000, 5000, 5001 and 60000 ms
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 1.13, 2.4, 2.5, 2.8, 2.10, 13.2, 13.3_

  - [x] 1.2 Add the tilt and Drag_Pad mapping in kit/inputs/tilt.ts
    - `MAX_ANGLE`, `TiltValue`, `roundAngle`, `tiltToValue`, `dragToValue` as in the design section "kit/inputs/tilt.ts (pure)"
    - `kit/inputs/tilt.test.ts` examples: 45.5 → 46, −45.5 → −45, clamping at ±90, −0 → 0, non-finite → 0; Drag_Pad centre and four corners; a pad with width or height ≤ 0 gives `[0, 0]`
    - _Requirements: 1.1, 1.3, 1.8, 1.12, 13.2, 13.3_

  - [x] 1.3 Add property test for the tilt mapping
    - Create `kit/inputs/test-arbitraries.ts` with angle doubles that include halves, edges, NaN, ±Infinity and −0
    - Test in `kit/inputs/tilt.test.ts`
    - **Property 1: Tilt mapping is total, in range and rounds halves up**
    - **Validates: Requirements 1.1, 1.3, 1.12, 12.1**

  - [x] 1.4 Add property test for the Drag_Pad mapping
    - Test in `kit/inputs/tilt.test.ts`, with positions inside and outside the pad generated inline
    - **Property 2: Drag_Pad mapping is linear and clamped**
    - **Validates: Requirements 1.8**

  - [x] 1.5 Add the shake detector in kit/inputs/shake.ts
    - `SHAKE_THRESHOLD = 20`, `SHAKE_COOLDOWN_MS = 1000`, `MotionLike`, `motionSize`, `ShakeState`, `INITIAL_SHAKE`, `detectShake` as in the design section "kit/inputs/shake.ts (pure)"
    - `kit/inputs/shake.test.ts` examples: one shake above the threshold; a reading inside the cooldown sends nothing and does not restart it; a reading at exactly the cooldown is a shake; `motionSize` with `accelerationIncludingGravity` null, with a null part, with only `acceleration` set, and with a normal reading
    - _Requirements: 2.1, 2.2, 2.9, 13.2, 13.3_

  - [x] 1.6 Add property test for the shake detector
    - Add a `(t, size)` reading-list generator with non-decreasing times to `kit/inputs/test-arbitraries.ts`; test in `kit/inputs/shake.test.ts`
    - **Property 4: Shake detector matches the model**
    - **Validates: Requirements 2.1, 2.2, 2.3**

  - [x] 1.7 Add the Event_Builder and Event_Parser in kit/inputs/events.ts
    - `TapEvent`, `ShakeEvent`, `VoteEvent`, `InputEvent`, `MAX_VOTE_ID`, `MAX_CHOICE_INDEX`, `Parsed<T>`, `isVoteId`, `isChoiceIndex`, `tapEvent`, `shakeEvent`, `voteEvent`, `parseEvent` as in the design section "kit/inputs/events.ts (pure)": exact key set, `Object.hasOwn`, fresh result objects, `RangeError` from `voteEvent`
    - `kit/inputs/events.test.ts` examples: one rejected payload each for an unknown `k`, an extra field, a missing field, a negative and a non-whole `id`, a negative and a non-whole `c`, plus an own `"__proto__"` key; one thrown error each for a negative, non-whole and too-large `id` and for `c` = −1 and 8
    - _Requirements: 5.1, 5.2, 5.3, 5.7, 5.8, 13.2, 13.3_

  - [x] 1.8 Add property test for the Event_Builder round trip
    - Add valid Input_Event and `(id, c)` double generators to `kit/inputs/test-arbitraries.ts` (no −0 where JSON must round-trip); test in `kit/inputs/events.test.ts`
    - **Property 6: Event_Builder throws on bad input and otherwise round-trips**
    - **Validates: Requirements 5.1, 5.4, 5.8**

  - [x] 1.9 Add property test for the Event_Parser
    - Add any-JSON and one-change mutation generators for Input_Events to `kit/inputs/test-arbitraries.ts`; test in `kit/inputs/events.test.ts` against a reference predicate written in the test
    - **Property 7: Event_Parser is total and exact**
    - **Validates: Requirements 5.2, 5.3, 5.5, 5.7**

  - [x] 1.10 Add the Command_Builder and Command_Parser in kit/inputs/commands.ts
    - `SignalCommand`, `VoteOpenCommand`, `VoteCloseCommand`, `ScreenCommand`, `MAX_CHOICES`, `MAX_CHOICE_LENGTH`, `isChoice`, `signalCommand`, `voteOpenCommand`, `voteCloseCommand`, `parseCommand` as in the design section "kit/inputs/commands.ts (pure)"; reuse `Parsed` and `isVoteId` from `events.ts`; copy `ch` on build and on parse
    - `kit/inputs/commands.test.ts` examples: one rejected payload each for an unknown `k`, an extra field, a missing field, a negative and a non-whole `id`, an empty `ch`, 9 Choices, an empty label, a 41-unit label; one thrown error each for a negative, non-whole and too-large `id`, 0 Choices, 9 Choices, an empty label and a 41-unit label
    - _Requirements: 6.1, 6.2, 6.3, 6.7, 13.2, 13.3_

  - [x] 1.11 Add property test for the Command_Builder round trip
    - Add valid Screen_Command generators (Choice strings with `<`, `&` and lone surrogates) to `kit/inputs/test-arbitraries.ts`; test in `kit/inputs/commands.test.ts`
    - **Property 8: Command_Builder throws on bad input and otherwise round-trips**
    - **Validates: Requirements 6.1, 6.5, 6.7**

  - [x] 1.12 Add property test for the Command_Parser
    - Add one-change mutation generators for Screen_Commands to `kit/inputs/test-arbitraries.ts`; test in `kit/inputs/commands.test.ts` against a reference predicate
    - **Property 9: Command_Parser is total and exact**
    - **Validates: Requirements 6.2, 6.3, 6.6**

  - [x] 1.13 Add the Open_Vote_Rule in kit/inputs/open-vote.ts
    - `OpenVote`, `VoteState`, `VoteStep`, `NO_VOTE`, `isSameVote`, `nextVoteState`, `markChoice` as in the design section "kit/inputs/open-vote.ts (pure)", returning `state` itself when nothing changes
    - `kit/inputs/open-vote.test.ts` examples: open with no Open_Vote, a different id, an equal id with other Choices (mark cleared), a Same_Vote (same object, mark kept), a matching and a non-matching close, a close with no Open_Vote, "joined"; `markChoice` with no Open_Vote and with an out-of-range index
    - _Requirements: 4.1, 4.2, 4.7, 4.8, 4.9, 4.11, 13.2, 13.3_

  - [x] 1.14 Add the Pure_Controller_File and phantoms import rules
    - `tests/imports.test.ts`: `PURE_CONTROLLER_FILES` with the six files of 1.1, 1.2, 1.5, 1.7, 1.10 and 1.13; `CONTROLLER_FORBIDDEN` (`document`, `window`, `navigator`, `WebSocket`, `fetch`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date.now`, `performance.now`); a test that each listed file exists and `findApis` finds none of them
    - `phantoms` case of `checkRelative`: accept `kit/sync`, `phantoms` or a target in `PURE_CONTROLLER_FILES`; report every other `kit/inputs/` or `kit/outputs/` target
    - Fake-import cases: `phantoms/a.ts` importing `../kit/inputs/events.ts` gives no violation; importing `../kit/inputs/tap-input.ts` gives one; update the existing "limits phantoms/ to kit/sync" case if its wording changes
    - _Requirements: 13.1, 13.8, 13.9, 13.10_

- [x] 2. Checkpoint - pure input rules
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 3. Outputs (`kit/outputs`)
  - [x] 3.1 Add the sound specs and AudioOut
    - `kit/outputs/sounds.ts` with `SoundSpec`, `SIGNAL_SOUND`, `TAP_SOUND`; `kit/outputs/audio.ts` with `AudioContextLike`, `AudioOut` and `createAudioOut(makeContext)` as in the design section "kit/outputs/audio.ts: AudioOut"
    - `kit/outputs/audio.test.ts` with a fake `AudioContextLike`: `unlock` calls `resume` synchronously and plays one 1-sample silent buffer; `play` builds new oscillator and gain nodes per call with the `SoundSpec` envelope; `supported` is false for a null factory and `resume()` rejects; a throwing factory makes `unlock` reject and the next call tries again; `isRunning` follows the context state
    - _Requirements: 3.3, 7.1, 7.4, 7.9, 9.2, 9.6, 9.10_

  - [x] 3.2 Add the Sound_Status rule and store
    - `kit/outputs/sound-status.ts` with `SoundStep`, `nextSoundStatus`, `SoundStatus` and `createSoundStatus(initial)` as in the design section "kit/outputs/sound-status.ts: Sound_Status"
    - `kit/outputs/sound-status.test.ts` examples: every row of the design table; `onChange` fires only on a real change; the Cancel stops further calls
    - _Requirements: 7.4, 7.10, 9.3, 9.10_

  - [ ]* 3.3 Add property test for the Sound_Status rule
    - Test in `kit/outputs/sound-status.test.ts`, steps generated inline
    - **Property 13: Sound_Status follows the two rules**
    - **Validates: Requirements 7.4, 7.10**

  - [x] 3.4 Add the Tap_Haptic
    - `kit/outputs/haptic.ts` with `TAP_HAPTIC_MS = 20`, `createTapHaptic(deps)` and `mountSwitchHaptic(doc)` as in the design section "kit/outputs/haptic.ts: Tap_Haptic"
    - `kit/outputs/haptic.test.ts` with a fake `Document`: `vibrate(20)` and no switch click when `vibrate` exists; one switch click when not; a throwing `vibrate` or `clickSwitch` is caught; the switch label is appended to `body`, visually hidden, `aria-hidden="true"`, not `display: none`
    - _Requirements: 8.2, 8.3, 8.4, 8.7_

  - [x] 3.5 Add the Flash
    - `kit/outputs/flash.ts` with `FLASH_MS = 300`, `FLASH_COLOUR`, `FlashView`, `createFlash(view, setTimer)` and `mountFlash(doc)` as in the design section "kit/outputs/flash.ts: Flash"
    - `kit/outputs/flash.test.ts` examples with a fake timer: one signal shows the view and hides it at 300 ms; a second signal at 200 ms keeps it shown until 500 ms with no `hide()` between; `dispose()` cancels the pending hide
    - _Requirements: 7.3, 7.7_

  - [ ]* 3.6 Add property test for the Flash timing
    - Test in `kit/outputs/flash.test.ts`, signal and check times generated inline
    - **Property 12: The Flash stays lit until 300 ms after the latest signal**
    - **Validates: Requirements 7.3, 7.7**

  - [x] 3.7 Add the Signal_Output
    - `kit/outputs/signal-output.ts` with `SignalResult` and `createSignalOutput({ audio, flash })` as in the design section "kit/outputs/signal-output.ts: Signal_Output": Flash first, no haptic port
    - `kit/outputs/signal-output.test.ts`: running → Flash and one `SIGNAL_SOUND`, `"played"`; not running → Flash, no sound, `"not running"`; throwing `play` → Flash, `"failed"`; the deps type has no haptic or vibrate member
    - _Requirements: 7.1, 7.4, 7.5, 7.8, 7.11_

  - [x] 3.8 Add the tap feedback
    - `kit/outputs/tap-feedback.ts` with `TapFeedback` and `createTapFeedback({ haptic, audio, soundStatus })` as in the design section "kit/outputs/tap-feedback.ts: tap feedback": haptic, then Audio_Resume, then the Tap_Sound only when `withSound` and the Sound_Status is "granted", each step in its own `try`
    - `kit/outputs/tap-feedback.test.ts`: a settled resume with a running context sets "granted"; a settled resume while not running leaves the status; no resume when `audio.supported` is false; `withSound` false never plays; a throwing haptic or `play` does not stop the other steps
    - _Requirements: 3.3, 3.4, 3.6, 7.9, 7.10, 8.1, 8.4, 8.6_

- [x] 4. Checkpoint - outputs
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 5. Input cores (`kit/inputs`)
  - [x] 5.1 Add the Tilt_Input core and Drag_Pad view
    - `kit/inputs/tilt-input.ts` with `Timer`, `SensorSource`, `FallbackView`, `OrientationLike`, `PadTouch`, `createTiltInput(deps)` and `mountTiltInput(doc, win, opts)` as in the design section "kit/inputs/tilt-input.ts: Tilt_Input", including the `Math.max(now() − startedAt, SENSOR_WAIT_MS)` clamp at the Sensor_Wait end and the `stopped` check in every handler
    - `kit/inputs/tilt-input.test.ts` examples with fake ports and a fake `Document` / `Window`: "denied" shows the pad at start with no orientation listener; "granted" with a reading before 1000 ms never shows the pad; early timer: no Real_Reading and the fake clock reads 999 ms when the Sensor_Wait timer fires → pad shown and `mode` is `"fallback-listening"`; a late first reading hides the pad and moves to `"sensor"`; a non-Real_Reading is ignored; nothing happens after `stop()`; the DOM view reports `move` only between `down` and `up`, and `pointercancel` ends the drag
    - _Requirements: 1.2, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 7.9, 8.5_

  - [ ]* 5.2 Add property test for the Tilt_Input timeline
    - Add Tilt_Input step-timeline generators (Real_Readings, null or non-finite readings, pad touches, clock advances, at most one `stop`) to `kit/inputs/test-arbitraries.ts`; test in `kit/inputs/tilt-input.test.ts` against a reference model
    - **Property 3: Tilt_Input timeline matches the model**
    - **Validates: Requirements 1.2, 1.4, 1.5, 1.6, 1.7, 1.9, 1.10, 1.11, 1.13, 7.9, 8.5**

  - [x] 5.3 Add the Shake_Input core and Shake_Button view
    - `kit/inputs/shake-input.ts` with `ShakeInputDeps`, `createShakeInput(deps)` and `mountShakeInput(doc, win, opts)` as in the design section "kit/inputs/shake-input.ts: Shake_Input", with the same Sensor_Wait clamp as the Tilt_Input; the Shake_Button `click` handler is attached only while the core has the tap listener
    - `kit/inputs/shake-input.test.ts` examples: "denied" shows the button at start with no `devicemotion` listener; early timer at 999 ms → button shown and `mode` is `"fallback-listening"`; a late first Motion_Reading hides the button; a detected shake sends one Shake_Event and runs no haptic; Shake_Button taps send one Shake_Event each with no cooldown and call `controllerTap(false)`; a "not sent" result does not change the detector; nothing happens after `stop()`
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 5.6, 8.5_

  - [ ]* 5.4 Add property test for the Shake_Input timeline
    - Add Shake_Input step-timeline generators (Motion_Readings of any size, non-Motion_Reading events, Shake_Button taps, clock advances, `sendEvent` results, at most one `stop`) to `kit/inputs/test-arbitraries.ts`; test in `kit/inputs/shake-input.test.ts`
    - **Property 5: Shake_Input timeline matches the model**
    - **Validates: Requirements 2.2, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 8.5**

  - [x] 5.5 Add the Tap_Input
    - `kit/inputs/tap-input.ts` with `TapInputDeps`, `createTapInput(deps)` and `mountTapInput(doc, deps)` as in the design section "kit/inputs/tap-input.ts: Tap_Input": `click` handler, `touch-action: manipulation`, never disabled, `sendEvent` inside a `try`
    - `kit/inputs/tap-input.test.ts` examples: one tap calls `sendEvent({ k: "tap" })` once, then `controllerTap(true)`; "not sent" still gives feedback and the next tap sends again; a throwing `sendEvent` still gives feedback; three taps 0 ms apart send three times
    - _Requirements: 3.1, 3.2, 3.5, 3.6, 5.6_

  - [ ]* 5.6 Add property test for taps
    - Test in `kit/inputs/tap-input.test.ts` with the real `createTapFeedback` over fake haptic, audio and Sound_Status; tap counts, results and throws generated inline
    - **Property 11: Every tap sends once and gives feedback once**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 7.9, 8.1, 8.4, 8.6**

  - [x] 5.7 Add the Vote_Input
    - `kit/inputs/vote-input.ts` with `VoteView`, `VoteInputDeps`, `VoteInput`, `createVoteInput(deps)` and `mountVoteInput(doc, deps)` as in the design section "kit/inputs/vote-input.ts: Vote_Input": `apply` through `nextVoteState`, redraw only when the state object changes, mark only after "sent"
    - `kit/inputs/vote-input.test.ts` examples with a fake `Document`: buttons in `ch` order; a label `<b>&` shows as typed and creates no element; buttons are never disabled; "sent" marks the Choice with `aria-pressed="true"`; "not sent" keeps the old mark; a Same_Vote causes no redraw; "joined" and a matching close remove all buttons
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 5.6_

  - [ ]* 5.8 Add property test for the Vote_Input
    - Add vote step generators (opens and closes from small id and Choice pools, "joined", Choice taps with `sendEvent` results) to `kit/inputs/test-arbitraries.ts`; test in `kit/inputs/vote-input.test.ts`
    - **Property 10: Open_Vote_Rule and Vote_Input match the model**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.7, 4.8, 4.9, 4.11, 12.5**

- [x] 6. Checkpoint - input cores
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 7. Phone client (`clients/phone`)
  - [x] 7.1 Request shake and sound in the start tap
    - `clients/phone/start-tap.ts`: `StartGrants`, `startTap(audio, timeoutMs?)`, `requestTilt` (renamed `requestMotion`), `requestShake`, `requestSound`, all through `withTimeout`; call order `audio.unlock()`, `DeviceOrientationEvent.requestPermission()`, `DeviceMotionEvent.requestPermission()`, wake lock, all before any `await`, as in the design section "clients/phone/start-tap.ts"
    - `clients/phone/start-tap.test.ts`: update the existing tests to the new signature; add four Grants; call order before the first `await`; no `DeviceMotionEvent` → "not supported"; no `requestPermission` → "granted"; a hanging request → "denied" at the timeout and a late settle ignored; no Web Audio → "not supported" for sound; `unlock` settling while not running → "denied"
    - `clients/phone/main.ts`: create one `AudioOut` with `window.AudioContext ?? window.webkitAudioContext`, pass it to `startTap`, show the four lines "Tilt", "Shake", "Wake lock", "Sound" in place of "Motion", and pass `grants.tilt` to the test pad
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10_

  - [x] 7.2 Add the Upright_Note
    - `clients/phone/upright-note.ts` with `UPRIGHT_TEXT`, `isLandscape(width, height)` and `createUprightNote(doc, win)` as in the design section "clients/phone/upright-note.ts: Upright_Note": an in-flow line, updated on `resize` and `orientationchange`
    - `clients/phone/upright-note.test.ts`: `isLandscape` examples (wider, taller, square); the note toggles on a fake `resize`; `dispose()` removes both listeners
    - `clients/phone/main.ts`: create one Upright_Note per page next to the away overlay, put it at the top of `#app`, dispose it on `pagehide` with `link.dispose()`
    - _Requirements: 10.7, 10.8, 10.9_

  - [x] 7.3 Add the Demo_Controller view
    - `clients/phone/demo-controller.ts` with `DemoControllerDeps`, `DemoController`, `ParsedCommandUse` and `createDemoController(deps)` as in the design section "clients/phone/demo-controller.ts: Demo_Controller": player line, delay line ("Delay: –" until the first sample), Sound_Status line, Tilt_Input, Shake_Input, Tap_Input ("Heartbeat") and an empty Vote_Input in one scrollable column; `delayText` moved here from `test-pad.ts`; `command(where, p)` through `parseCommand`
    - `clients/phone/demo-controller.test.ts` with fake `Document` / `Window`: the `delayText` cases from `test-pad.test.ts`; a rejected payload changes nothing; a broadcast `signal` returns `"ignored"`; a private `signal` returns `"signal"`; vote commands reach the Vote_Input from both paths; the Sound_Status line follows `onChange`; `dispose()` removes the `deviceorientation` and `devicemotion` listeners, and two controllers in a row leave at most one of each
    - Not yet used by `main.ts`; 7.4 wires it in
    - _Requirements: 4.9, 6.4, 7.2, 10.1, 10.2, 10.5, 10.10_

  - [x] 7.4 Replace the test pad with the Demo_Controller
    - `clients/phone/main.ts`: once per page, `mountFlash` + `createFlash`, `mountSwitchHaptic` + `createTapHaptic` (`navigator.vibrate` bound when it is a function, else null); after the start tap, `createSoundStatus(grants.sound)`, `createTapFeedback` and `createSignalOutput`
    - On "joined": `controller?.dispose()`, then a new Demo_Controller with the page's one set of Grants; on "delay": `controller?.showDelay`; on `private` / `broadcast`: `controller?.command(...)`, and for `"signal"` call `signalOutput.signal()` and apply `signal-not-running` when it returns `"not running"`; on `ended`, `joining` or `reconnecting`: `controller?.dispose(); controller = null`; `screen-away` does not dispose
    - Remove the `test-pad.ts` imports and delete `clients/phone/test-pad.ts` and `clients/phone/test-pad.test.ts`
    - `tests/imports.test.ts`: check that `clients/phone/test-pad.ts` does not exist and that no file imports a path ending in `test-pad.ts`
    - _Requirements: 4.9, 6.4, 7.1, 7.2, 7.3, 7.4, 7.11, 10.3, 10.4, 10.5, 10.6_

- [x] 8. Checkpoint - phone client
  - [x] 8.1 Give the permission prompts a 30 s Permission_Timeout
    - `clients/phone/start-tap.ts`: add `export const PERMISSION_REQUEST_TIMEOUT_MS = 30000`; change the signature to `startTap(audio, startTimeoutMs = START_REQUEST_TIMEOUT_MS, permissionTimeoutMs = PERMISSION_REQUEST_TIMEOUT_MS)`; `requestTilt` and `requestShake` go through `withTimeout` with `permissionTimeoutMs`, `requestWakeLock` and `requestSound` go through it with `startTimeoutMs`; the call order (`audio.unlock()`, tilt permission, shake permission, wake lock) and "all four requests started before the first `await`" stay unchanged, as in the design section "clients/phone/start-tap.ts"
    - `clients/phone/start-tap.test.ts` (fake timers): update the existing hanging-request and late-settle tests that assume 3000 ms for a permission request so they use the Permission_Timeout; add: a tilt or shake permission request settling at 5000 ms → "granted"; one settling at 30000 ms, after the timer fired (late settle) → "denied"; a hanging wake lock or Audio_Unlock → "denied" at 3000 ms while a permission request is still open, with the other Grants unchanged; `startTap` with the default limits resolves at the latest at 30000 ms
    - `clients/phone/main.ts` needs no change: it calls `startTap(audio)`, which uses the default limits
    - _Requirements: 9.3, 9.7, 9.8, 9.10_

  - [x] 8.2 Hide the fallback on the first reading when the fallback is showing
    - `kit/inputs/tilt-input.ts` (`onOrientation`, first-reading block) and `kit/inputs/shake-input.ts` (`onMotion`, same block): on the first reading, hide the fallback (Drag_Pad or Shake_Button) and detach its listener when `mode === "fallback-listening"`, instead of using the result of `inputMode(grant, null, t)`; remove the local `m`, which is then unused
    - Reason: the Sensor_Wait timer can fire while the clock reads 999 ms (the elapsed time is clamped to the Sensor_Wait, so the fallback is shown); a first reading at 999.5 ms then makes `inputMode` return "sensor" and the fallback would stay visible
    - `kit/inputs/tilt-input.test.ts` and `kit/inputs/shake-input.test.ts`: the timer fires with the fake clock at 999 ms → the fallback is shown and `mode` is "fallback-listening"; then the first reading at 999.5 ms → the fallback is hidden, no fallback listener is left, and `mode` is "sensor"
    - _Requirements: 1.5, 1.7, 1.13, 2.5, 2.10_

  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 9. Screen Debug_Controls (`clients/screen`)
  - [x] 9.1 Add the debug vote and event log helpers
    - `clients/screen/debug-controls.ts` with `DebugVoteState`, `openTestVote`, `closeVote`, `EventLogEntry`, `EVENT_LOG_SIZE`, `addLogEntry` and `logText` as in the design section "clients/screen/debug-controls.ts: Debug_Controls" (pure helpers only)
    - `clients/screen/debug-controls.test.ts` examples: first open gives id 1 with connected names in Slot order; no connected Player gives null and keeps the state; close before any open gives null; close twice gives the same id; the 11th entry drops the oldest; `logText` for tap, shake and vote
    - _Requirements: 11.4, 11.5, 11.6, 11.7, 11.9_

  - [ ]* 9.2 Add property test for the debug vote ids and Choices
    - Test in `clients/screen/debug-controls.test.ts`, press lists and Player lists generated inline
    - **Property 14: Debug vote ids and Choices**
    - **Validates: Requirements 11.4, 11.5, 11.6, 11.9**

  - [ ]* 9.3 Add property test for the Input_Event list
    - Test in `clients/screen/debug-controls.test.ts`
    - **Property 15: The Input_Event list keeps the 10 newest**
    - **Validates: Requirements 11.7**

  - [x] 9.4 Show the Debug_Controls on the screen with debug=1
    - `clients/screen/player-list-view.ts`: optional `extra(player)` callback whose node is appended to that Player's row; existing callers unchanged
    - `clients/screen/debug-controls.ts`: `mountDebugControls(container, link)` with "Open test vote" and "Close vote" buttons (`link.broadcast`), the per-Player "Signal" button for `st === "connected"` (`link.sendPrivate(id, signalCommand())` once per press, nothing else on the Screen changes), and `link.onEvent` → `parseEvent` → `addLogEntry` with the name from `link.players`, drawn with `textContent` only
    - `clients/screen/main.ts`: mount the Debug_Controls and pass `extra` only when `isDebugOn(location.search)` is true
    - `clients/screen/debug-controls.test.ts` with a fake link and `Document`: a rejected payload adds no entry; "Signal" only for connected Players; one press sends one private message; no Debug_Controls without `debug=1`
    - _Requirements: 7.6, 11.1, 11.2, 11.3, 11.7, 11.8, 11.10_

  - [ ]* 9.5 Do not advance the vote id when the broadcast is not sent (debug-controls.ts lines 70-75); add a test that a 'not sent' broadcast leaves the vote state unchanged

- [ ] 10. Checkpoint - real-phone check (manual, nothing is coded in this task)
  - First run `npx tsc --noEmit` and `npx vitest --run`; both must pass.
  - The user starts the server (`npm run dev:server`) and the Vite dev server (`npm run dev`), shares them through the cloudflared tunnel, opens the Screen with `?debug=1`, and joins with one iPhone and one Android phone (silent switch off on the iPhone, since iOS mutes Web Audio on silent).
  - Checklist, on both phones unless noted:
    1. Start tap: four lines "Tilt", "Shake", "Wake lock", "Sound" with real statuses; iOS asks once for motion access.
    2. Tilt: tilting raises that phone's rate in the screen delay panel toward 30/s; lying still drops it near 0.
    3. Drag_Pad fallback: desktop Chrome shows the Drag_Pad and the Shake_Button after 1 s, and dragging sends values. Late-reading switch: an Android phone that starts lying still and shows the Drag_Pad hides it and uses tilt once picked up.
    4. Shake: a firm shake adds one "shake" entry to the Debug_Controls list; walking with the phone adds none; where the Shake_Button shows, each tap adds one entry.
    5. Heartbeat: each tap gives one haptic tick and one thump, and fast taps each add a "tap" entry.
    6. Vote: "Open test vote" shows the player names; tapping marks one; tapping another moves the mark; "Close vote" clears the buttons; the list shows each vote with its id and Choice index.
    7. Signal: a player's "Signal" button makes only that phone flash pale green for about 300 ms and beep, with no vibration; the other phone does nothing; the Screen shows nothing outside the Debug_Controls.
    8. Upright_Note: rotating to landscape shows the note and tilt keeps flowing (rate unchanged); rotating back hides it.
    9. Audio after lock: lock and unlock the phone, then Signal: Flash only and "Sound: denied"; one Heartbeat tap brings back "Sound: granted" and the next Signal beeps.
    10. Delay: the delay panel shows per-phone median and p95 one-way delay. Targets from `realtime.md`: with 4 phones median < 50 ms and p95 < 100 ms; with 2 phones compare with the spike baseline (median about 18 ms, p95 about 60 ms).
  - Stop here and wait for the user's results. Do not change any code in this task.
  - Change `SHAKE_THRESHOLD` or `SHAKE_COOLDOWN_MS` in `kit/inputs/shake.ts` only if the user reports a shake problem, and only to the values the user agrees to. Any other problem becomes a fix task agreed with the user before group 11.

- [ ] 11. Phantoms (`phantoms/`)
  - [ ] 11.1 Add tilt, shake, tap and vote to the Phantom
    - `phantoms/phantom.ts`: `tilt(x, y)` → `setInput(tiltToValue(x, y))`; `shake()`, `tap()`, `vote(id, c)` → `sendEvent` with the Event_Builder payload, returning its result; `voteEvent` throws before any send; raw `setInput` / `sendEvent` unchanged; imports only `kit/inputs/tilt.ts` and `kit/inputs/events.ts` from `kit/inputs/`
    - `phantoms/phantom.test.ts` with a fake link: `tilt` passes the mapped value (including NaN → 0); `tap` / `shake` / `vote` send the exact payload once and return the link's result; `vote(−1, 0)` throws and sends nothing; raw `setInput` / `sendEvent` pass values unchanged
    - _Requirements: 5.6, 12.1, 12.2, 12.3, 12.8, 12.9, 12.11, 13.9_

  - [ ] 11.2 Track signals and the Open_Vote in the Phantom
    - `phantoms/phantom.ts`: `signals` getter (starts at 0, never reset) and `openVote` getter; in `#onEvent`, `parseCommand` on `private` (a `signal` adds 1, vote commands go through `nextVoteState`), only vote commands on `broadcast`, `{ k: "joined" }` on "joined"; rejections ignored; `privates` and `broadcasts` arrays kept
    - `phantoms/phantom.test.ts`: a private signal counts, a broadcast signal does not; a rejected payload changes nothing and does not throw; `signals` survives "joined" while `openVote` is cleared; a Same_Vote keeps the Open_Vote; a matching close clears it
    - _Requirements: 12.4, 12.5, 12.6, 12.7, 12.10, 12.11, 13.9_

- [ ] 12. Checkpoint - Phantoms
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [ ] 13. End-to-end tests (`tests/`)
  - [ ] 13.1 Add the end-to-end test for Phantom input events
    - `tests/controller.test.ts`: the test server, a fake screen and 2 Phantoms in one Room; for each of `tap()`, `shake()` and `vote(id, c)`, the same Phantom then sends a raw `sendEvent("marker")`; the test waits with `screen.waitFor` for that marker from that Player_Id and asserts exactly one non-marker `event` from that Player_Id came before it, and that `parseEvent` of its payload equals what the Phantom built; no sleeps; extend `tests/helpers/fake-screen.ts` only if it lacks a way to read received `event` messages
    - _Requirements: 12.3, 13.4_

  - [ ] 13.2 Add the end-to-end tests for signals and vote open
    - `tests/controller.test.ts`: the fake screen sends a private `signal` to one of 2 Phantoms, then a broadcast; after both Phantoms got the broadcast, the signal counts are 1 and 0; a broadcast `vote-open` gives each Phantom's `openVote` the same id and Choices in order
    - _Requirements: 12.4, 12.6, 13.6, 13.7_

- [ ] 14. Final checkpoint
  - Run `npx tsc --noEmit` and `npx vitest --run` from the repository root: both exit with code 0 and no test is skipped or left as `todo` (Requirement 13.5).
  - Confirm that `clients/phone/test-pad.ts` and `clients/phone/test-pad.test.ts` are gone and no file imports `test-pad.ts`.
  - Confirm that `.kiro/hooks/check.sh` reports no trademarked names from `.kiro/trademarks.txt`.
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. They are the property tests that Requirement 13 does not ask for (Properties 2, 3, 5, 10, 11, 12, 13, 14 and 15). Their parent tasks still include example tests for the same code. Every test that Requirements 13.3 to 13.10 ask for is required: Properties 1, 4, 6, 7, 8 and 9, all example lists of Requirement 13.3, the import rules, and the `tests/` end-to-end tests.
- Each task is one commit through the PostTaskExec hook, which commits only when `.kiro/hooks/check.sh` passes. Checkpoint tasks change no files, so the hook commits nothing for them.
- Task 10 is a stop point: the user tests on real phones and reports. No task after it starts until the user has replied.
- `kit/inputs/test-arbitraries.ts` is created in 1.3 and extended by later property tasks. Property tests in `kit/outputs/` and `clients/screen/` build their small generators inline.
- The manual group review in `.kiro/steering/review-task-group.md` is never run automatically; each checkpoint only mentions it.
- Tasks 8.1 and 8.2 come from the group 5-8 review. They run one at a time, 8.1 first, and the work stops after 8.2.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.5", "1.7"] },
    { "id": 2, "tasks": ["1.3", "1.10"] },
    { "id": 3, "tasks": ["1.4", "1.6", "1.13"] },
    { "id": 4, "tasks": ["1.8"] },
    { "id": 5, "tasks": ["1.9"] },
    { "id": 6, "tasks": ["1.11"] },
    { "id": 7, "tasks": ["1.12", "1.14"] },
    { "id": 8, "tasks": ["3.1", "3.2", "3.4", "3.5"] },
    { "id": 9, "tasks": ["3.3", "3.6", "3.7", "3.8"] },
    { "id": 10, "tasks": ["5.1", "5.3", "5.5", "5.7"] },
    { "id": 11, "tasks": ["5.2", "5.6"] },
    { "id": 12, "tasks": ["5.4"] },
    { "id": 13, "tasks": ["5.8"] },
    { "id": 14, "tasks": ["7.1"] },
    { "id": 15, "tasks": ["7.2", "7.3"] },
    { "id": 16, "tasks": ["7.4"] },
    { "id": 17, "tasks": ["8.1"] },
    { "id": 18, "tasks": ["8.2"] },
    { "id": 19, "tasks": ["9.1"] },
    { "id": 20, "tasks": ["9.2"] },
    { "id": 21, "tasks": ["9.3"] },
    { "id": 22, "tasks": ["9.4"] },
    { "id": 23, "tasks": ["11.1"] },
    { "id": 24, "tasks": ["11.2"] },
    { "id": 25, "tasks": ["13.1"] },
    { "id": 26, "tasks": ["13.2"] }
  ]
}
```
