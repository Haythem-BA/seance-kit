# Implementation Plan: phone-feedback

## Overview

The plan has four build groups, one per area, and a checkpoint. The groups run in this order: the kit feedback module and mute state (group 1), the Mute_Toggle and the gated audio in the phone shell (group 2), the Ghost Run moments (group 3), and the Spirit Board moments (group 4). Group 5 is the checkpoint.

Each task runs in its own sub-agent (`run-task-groups.md`). After each task, the PostTaskExec hook runs `.kiro/hooks/check.sh` and commits only when every check passes. Each task leaves the repo compiling with all tests green.

All code follows the steering: no enums, namespaces or parameter properties; `import type` for type-only imports; relative imports end in `.ts`; unit tests sit next to the code. No property-based tests are written for this spec.

## Tasks

- [ ] 1. Kit feedback module and mute state
  - [ ] 1.1 Add the sounds, the buzz patterns and the Feedback_Module
    - Create `kit/outputs/feedback-sounds.ts` with the four Sound_Name specs (`thud`, `tick`, `chime`, `moan`) from the design section "Sounds and patterns". Each sound's total length is under 1000 ms. Add the four Buzz_Pattern constants from the same section, including `SCARE_BUZZ_PATTERN` = `[200, 100, 400]`.
    - Create `kit/outputs/feedback.ts` with `createFeedback(deps)`, which returns `{ buzz, sound }`, as in the design section "Feedback and mute modules". `buzz` makes no call when the total length is above 1000 ms, and calls `vibrate` inside try/catch. `sound` calls `audio.play` only when `audio.isRunning()` is true. Both do nothing while `muted()` is true. The module does not import anything from `games/` or `clients/`.
    - Test in `kit/outputs/feedback.test.ts`:
      - one `buzz` call makes one vibrate call with the same pattern (1.1, 1.2)
      - a pattern above 1000 ms makes no vibrate call and no error (1.3)
      - a missing or throwing `vibrate` gives no error (1.4)
      - `sound("moan")` plays the moan spec once, and the total is under 1000 ms (1.6)
      - audio not running means no `play` call (1.7)
      - while muted, `buzz` and `sound` do nothing (2.3)
      - a missing vibrate and a missing audio give no-ops without a throw (5.3)
      - every sound and pattern total is under 1000 ms (5.1)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.3, 5.1, 5.3_

  - [ ] 1.2 Add the Mute module
    - Create `kit/outputs/mute.ts` with `MUTE_KEY = "seance-sound-muted"`, `createMute(storage)`, and `createGatedAudio(audio, mute)`, as in the design section "Feedback and mute modules".
    - `createMute` reads the key once. A `null` storage, or a throw from `getItem` or `setItem`, keeps the state in a variable for the page load.
    - `createGatedAudio` returns the same shape as the existing `AudioOut` (read `kit/outputs/audio.ts` for the types). `play` does nothing while muted. `loop` keeps the live loops in a Set. On each toggle, every live loop gets `setLevel(level * (muted ? 0 : 1), ramp)`, using the ramp time that `audio.ts` already uses. `isRunning` passes through unchanged.
    - Test in `kit/outputs/mute.test.ts`:
      - a stored value is read on create (2.5)
      - nothing stored means not muted (2.5)
      - a throwing or missing storage keeps the state in memory (2.6)
      - `toggle` writes the key and flips the state (2.3)
      - gated `play` does nothing while muted and plays while not muted (2.3)
      - a running loop drops to level 0 on mute and returns on unmute (2.3)
    - _Requirements: 2.3, 2.5, 2.6_

- [ ] 2. Mute toggle and shell wiring
  - [ ] 2.1 Add the Mute_Toggle and wire the feedback into the phone shell
    - Create `clients/phone/mute-toggle.ts` as in the design section "Mute toggle placement". It makes one `<button type="button">` with text "Sound on" or "Sound off", and sets `aria-pressed` to `"true"` while muted. It is fixed at the bottom right inside the safe area, at least 44 × 44 CSS px, with `white-space: nowrap` and `z-index: 20`.
    - Change `clients/phone/shell.ts`:
      - create `Mute` from `localStorage` (or `null`)
      - create `Feedback` with `navigator.vibrate` (or `null`) and the gated audio
      - mount the toggle on `document.body`
      - add `feedback` and `mute` to `PhoneShellParts`
      - pass the gated audio to the games as `audio`, so every existing game sound is silenced when muted
      - leave the Tap_Haptic ungated (design "Decisions")
    - Add `padding-bottom: 64px` to `#app` so that no view sits under the button.
    - Test in `clients/phone/mute-toggle.test.ts`:
      - the label and `aria-pressed` for both states (2.2)
      - the button shows after the Start_Tap and is at the bottom right (2.1)
      - a click flips the state, the label and `aria-pressed` (2.3)
    - Manual check, not a Vitest test: at 320 and 390 CSS px in portrait, the text shows in full and does not overlap another part of the view (2.7). Use the Playwright tools on `localhost:5173` (`.kiro/steering/mcp-usage.md`). The user starts the dev server.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [ ] 3. Ghost Run moments
  - [ ] 3.1 Add the phone feedback for snag, clean and round end
    - Change `games/ghost-run/phone.ts`:
      - `snag` calls `feedback.buzz([100])` and `feedback.sound("thud")` in the same handler, and keeps its existing flash. The old signal chime is not played for snag.
      - `clean` calls `feedback.sound("tick")` and makes no vibration.
      - `round-end` with `ESCAPED` calls the happy buzz and `chime`. With `LOST` it calls `[600]` and `moan`. Any other outcome does nothing.
      - The flick sound uses the gated audio from the shell (no extra change).
      - If the phone's message parser rejects an unknown `k`, add `clean` to it. Design "Decisions" assumes it ignores unknown values.
    - Test in `games/ghost-run/phone-feedback.test.ts`:
      - snag calls `buzz([100])` and `sound("thud")`, and the flash still shows while muted (2.4, 3.1)
      - clean calls `sound("tick")` once and no buzz (3.2)
      - ESCAPED calls the happy buzz and `chime` (3.3)
      - LOST calls `[600]` and `moan` (3.4)
      - any other outcome plays nothing (3.5)
    - _Requirements: 2.4, 3.1, 3.2, 3.3, 3.4, 3.5, 5.4_

  - [ ] 3.2 Send the clean message from the Round_Host
    - Change `games/ghost-run/host/round-host.ts`: in the wave loop, the empty `else` branch sends `{ k: "clean" }` privately to that ghost. It sends one message per ghost per clean wave. Non-ghosts and Phantoms get nothing, because Phantom ghosts are not in `ghostIds`.
    - `kit/sync/messages.ts` does not change.
    - Create `kit/sync/messages.test.ts` (new, since the file does not exist yet). It checks that `MESSAGES` keeps its 21 existing types and has no `clean` key.
    - Test in `games/ghost-run/host/round-host-clean.test.ts`:
      - one `clean` per clean ghost per wave, none to a player or a Phantom (3.6)
      - the round state after a clean wave is the same with and without a listener on `clean` (5.4)
    - _Requirements: 3.6, 5.4, 5.5_

- [ ] 4. Spirit Board moments
  - [ ] 4.1 Add the win sound, the Scare_Buzz through feedback and the no-buzz cases
    - Change `games/spirit-board/phone/phone-view.ts`: `PhoneStep` gets `win: boolean`, set to `true` for `ph: "won"`.
    - Change `games/spirit-board/phone.ts`:
      - on `win`, call `feedback.sound("chime")` and the happy buzz in the same handler
      - `runScareBuzz` calls `feedback.buzz(SCARE_BUZZ_PATTERN)` in place of the direct `navigator.vibrate` call
      - a Lost phase plays no other sound from this spec
      - `wrong`, `beat`, `signal` and `intensity` make no vibration
    - Do not change `games/spirit-board/rules/` or `games/spirit-board/host/`.
    - Test in `games/spirit-board/phone-feedback.test.ts`:
      - `ph: "won"` sets `win` and calls `chime` and the happy buzz (4.1)
      - `ph: "lost"` on a Role_View or the Watcher_View calls `buzz(SCARE_BUZZ_PATTERN)` once and no sound (4.2)
      - `wrong`, `beat`, `signal` and `intensity` make no buzz call (4.3)
    - _Requirements: 4.1, 4.2, 4.3, 5.4_

- [ ] 5. Checkpoint - phone feedback
  - Run `npx tsc --noEmit`, `npx vitest --run` and `bash .kiro/hooks/check.sh`. Ensure all of them pass. If one fails, stop and report which one and why.

## Decisions

- **Four build groups, six build tasks, one checkpoint.** Each area is one top-level group, and the design's test list fits within the six tasks.
- **Factory export.** Requirement 1.1 says the module exports `buzz` and `sound`. The design exports `createFeedback`, which returns both, so the shell can pass in the vibrate function, the audio and the mute state. Tests need no globals. This follows the design.
- **No tasks.meta.json.** That file stores property-based test results only. This spec has no property-based tests, so the file is not written.
- **No extra tests.** Every test is one the design names. No optional `[ ]*` tests are added.
- **Layout check is manual.** Requirement 2.7 needs a real layout, and jsdom has none, so it is checked by Playwright screenshots at 320 and 390 px, not by Vitest.
- **Snag sound.** The thud replaces the signal chime for snag. The flash stays.
- **Mute silences the Scare_Buzz.** This changes spirit-board-look Requirement 21.7 for muted phones only, as the requirements say.
- **Unknown message values.** The phone's parser is assumed to ignore unknown `k` values. If it rejects `clean`, task 3.1 adds it.
- **No change outside the groups.** The `rules/` and `host/` folders of Spirit Board are not changed, and no protocol type is added. Both are checked by `git diff --stat` at review, not by a test.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"]},
    { "id": 1, "tasks": ["1.2"]},
    { "id": 2, "tasks": ["2.1"]},
    { "id": 3, "tasks": ["3.1"]},
    { "id": 4, "tasks": ["3.2"]},
    { "id": 5, "tasks": ["4.1"]},
    { "id": 6, "tasks": ["5"]}
  ]
}
```
