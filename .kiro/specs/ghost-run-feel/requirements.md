# Requirements Document

## Introduction

This spec makes five changes so that Ghost Run feels responsive on the Screen and on the Phone:

1. The Screen lobby drops the stray stitch stars.
2. The Phone ghost badge gets eyes that match the Screen ghosts.
3. Each counted flick gives the player an instant flash and a small sound on the Phone, within a flash limit.
4. Each counted flick makes the matching ghost hop on the Screen. The hop is free, so the rules scoring does not change.
5. The Flick_Input jump window widens from 0.3 s to 0.45 s, so flicks that arrive late over the network still count.

The Ghost Run rules, Round_Host scoring, and Phone flow come from the earlier Ghost Run specs. This spec changes them only where a change below names them. Manual play on real phones is out of scope.

Constraints for this spec:

- No property-based tests. Every acceptance criterion is checked by an example test.
- No file changes outside the code named in the criteria and the matching test files. This spec file is the only document it creates.
- The checkpoint is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root, in single-run mode. No watch mode is used.

## Glossary

- **Screen**: The big shared display that draws Ghost Run. Its ghost drawing is in `games/ghost-run/screen/draw-ghosts.ts`.
- **Lobby_View**: The Screen lobby view drawn by `games/ghost-run/screen/lobby-view.ts`.
- **Star_List**: The `STARS` list in `games/ghost-run/screen/lobby-view.ts` and the loop that draws it.
- **Phone**: A player's controller. Its ghost badge is drawn by `ghostBadge()` in `games/ghost-run/phone/views.ts`.
- **Ghost_Badge**: The small ghost picture on the Phone drawn by `ghostBadge()`.
- **Eye_Pair**: The two eyes of a ghost. Each eye is one ink circle with two linen highlight dots. (Changed by the ghost-run-kit-look spec, 2026-11-26: the Eye_Pair is now the kit ghost face: oval ink eyes with one white dot, a smile and pink cheeks.)
- **Flick_Input**: The object returned by `createFlickInput` in `kit/inputs/flick-input.ts`. It counts Jumps from upward flicks of the phone.
- **Flick_Callback**: The new optional `onFlick` option of the Flick_Input. It runs once for each counted Jump, after the Jump is added to the count.
- **Flick_Feedback**: The instant flash and short sound the Phone plays for one counted Flick.
- **Flash_Limit**: The rule that the Phone starts at most 3 flashes in any window of 1 s.
- **Flash_Limiter**: The part of the Phone that enforces the Flash_Limit and decides whether a Flick_Feedback flashes.
- **Host**: The object returned by `createRoundHost` in `games/ghost-run/host/round-host.ts`. It counts the Jumps of each Phone and runs the rules.
- **Jump_Event**: One counted Jump of one ghost, recorded by the Host with the round time at which the Host received it.
- **Last_Jump_Time**: For each ghost k, the round time of the most recent Jump_Event of ghost k. It is null before the first Jump_Event of that ghost.
- **Hop**: A short free lift of a ghost on the Screen that starts at its Last_Jump_Time. It is drawn only from the Last_Jump_Time and does not change any rule value.
- **Hop_Duration**: The length of a Hop, fixed at 0.25 s.
- **Credit**: A rules entry that gives a ghost clean-pass credit. Credits are set only by the rules, not by the Hop.
- **Jump_Window**: The window of round time around an obstacle, in which a Jump_Event counts as a clean pass. Its length is `JUMP_WINDOW_S` in `games/ghost-run/constants.ts`.
- **Receive_Time**: The round time at which the Host gets a Flick_Input message.

## Requirements

### Requirement 1: Remove the stars from the Screen lobby

**User Story:** As a player, I want the Screen lobby to show no stray stars, so that the lobby looks clean before a round starts.

#### Acceptance Criteria

1. THE Lobby_View SHALL NOT contain the Star_List, so the `STARS` list is removed from `games/ghost-run/screen/lobby-view.ts`.
2. THE Lobby_View SHALL NOT draw any star, so the loop that draws the Star_List is removed from `games/ghost-run/screen/lobby-view.ts`.
3. WHEN the Lobby_View draws a frame, THE Lobby_View SHALL draw every other element of the lobby as it did before this change.
4. THE existing lobby tests in `games/ghost-run/screen/` SHALL pass, and any test that asserted the presence of stars SHALL be changed to assert their absence.

### Requirement 2: Eyes on the Phone ghost badge

**User Story:** As a player, I want the ghost on my phone to have eyes, so that it looks like the ghosts on the Screen.

#### Acceptance Criteria

1. WHEN `ghostBadge()` draws a Ghost_Badge, THE Ghost_Badge SHALL draw one Eye_Pair in addition to its body.
2. WHEN `ghostBadge()` draws an Eye_Pair, THE Eye_Pair SHALL draw an ink circle with radius 5.6 centred at (21, 29) and another centred at (39, 29).
3. WHEN `ghostBadge()` draws an Eye_Pair, THE Eye_Pair SHALL draw two linen dots of radius 1 on each ink circle, at 1.7 units to the left and 1.7 units to the right of the centre of that circle, in the same order as `drawEyes` in `games/ghost-run/screen/draw-ghosts.ts`. (Changed by the ghost-run-kit-look spec, 2026-11-26: the eyes are now the kit ghost face with one white dot per eye, not two linen dots.)
4. WHEN `ghostBadge()` is called with any seat colour, THE Ghost_Badge SHALL draw the Eye_Pair with the same geometry, so the eyes do not depend on the seat.
5. THE test file for `games/ghost-run/phone/views.ts` SHALL include one example test that records the drawing calls of `ghostBadge()` and checks the two ink circles and the four linen dots at the positions in criteria 2 and 3. (Changed by the ghost-run-kit-look spec, 2026-11-26: the test now checks the kit ghost face, not two circles and four dots.)

### Requirement 3: Flick feedback on the Phone

**User Story:** As a player, I want the phone to flash and click on every flick I make, so that I know the game counted my jump at once.

#### Acceptance Criteria

1. THE Flick_Input SHALL accept an optional `onFlick` option in its dependencies, and SHALL call Flick_Callback once for each Jump it counts.
2. WHEN the Flick_Input counts a Jump, THE Flick_Input SHALL call Flick_Callback after the Jump is added to the count and after the new count is sent with `setInput`.
3. WHEN the Flick_Input is created without an `onFlick` option, THE Flick_Input SHALL count Jumps and send them exactly as it did before this change.
4. WHEN Flick_Callback runs in `games/ghost-run/phone.ts`, THE Phone SHALL play one Flick_Feedback, consisting of a flash of the Ghost_Badge or of the Phone screen, and one short sound.
5. WHILE the Flash_Limiter has started 3 flashes within the last 1 s, THE Phone SHALL play the sound of a Flick_Feedback and SHALL NOT start a flash for that Flick_Feedback.
6. THE Flash_Limiter SHALL measure the 1 s window with the clock passed to it, so that a test can drive it with a fake clock.
7. THE test suite SHALL include one safety test that feeds 30 Flick_Feedback calls spaced 0.05 s apart and checks that the Phone starts no more than 3 flashes in any 1 s window.

### Requirement 4: Ghost hop on every counted flick on the Screen

**User Story:** As a player, I want each ghost on the Screen to hop on every jump I make, so that I can see my flick on the big screen even when the jump does not score.

#### Acceptance Criteria

1. WHEN the Host counts a Jump of ghost k, THE Host SHALL record a Jump_Event with ghost k and the Receive_Time of that Jump.
2. THE Host view SHALL expose the Last_Jump_Time of each ghost, so that the Screen can read it from the view.
3. WHEN the Screen draws a ghost k whose Last_Jump_Time is set and whose time since that Last_Jump_Time is less than Hop_Duration, THE Screen SHALL lift ghost k along a sine arc from 0 to its Hop lift and back to 0 over Hop_Duration.
4. WHEN the Screen draws a ghost k whose Last_Jump_Time is null or whose time since that Last_Jump_Time is at least Hop_Duration, THE Screen SHALL draw ghost k without a Hop.
5. WHILE ghost k is in a Snag_Visual, THE Screen SHALL draw ghost k without a Hop.
6. THE Host SHALL NOT change any Credit, snag, distance, clean-pass, or `round-end` value because of the Last_Jump_Time, so the rules scoring stays the same.
7. THE test suite SHALL include one example test that a counted Jump of ghost 2 with no Credit sets the Last_Jump_Time of ghost 2 and leaves the scoring result unchanged, and one example test that the Screen draws ghost 2 lifted at 0.1 s after that Jump and not lifted at 0.3 s after it.

### Requirement 5: Wider jump window

**User Story:** As a player on a slow network, I want my flicks to count when they reach the host a little late, so that a good flick does not fail because of lag.

#### Acceptance Criteria

1. THE constant `JUMP_WINDOW_S` in `games/ghost-run/constants.ts` SHALL be 0.45.
2. WHEN a Jump_Event has a Receive_Time within the Jump_Window of an obstacle, THE Host SHALL treat the Jump as a clean pass for that obstacle, so the window is measured from the Receive_Time.
3. THE change SHALL update every test under `games/ghost-run/` and `tests/` that asserts the value 0.3 for `JUMP_WINDOW_S` or depends on a result that changed because of the wider window, so that each such test passes with 0.45.
4. THE change SHALL change `PHANTOM_ERROR_S` from 0.4 to 0.6 (the same Phantom miss share as before) and no other constant in `games/ghost-run/constants.ts`.
5. WHEN the existing whole-round tests in `tests/` run after this change, THE tests SHALL pass with the same Outcomes they had before this change.

## Decisions

- **Five requirements, one per change.** The brief lists five changes, so each one is a requirement. Each requirement has example criteria only.
- **Flash limit and sound.** The Flash_Limit applies to flashes only. Every counted Flick plays its sound, even when the flash is skipped. The brief asks for a sound on every flick, and the flash limit is about light. A flicker-safe sound is short and quiet, so the sound is not limited.
- **Flash choice.** Each Flick_Feedback flashes the Ghost_Badge. A screen-wide flash is not used, because a full-screen flash on every flick is harder on the eyes than the ghost flash, and the brief allows either.
- **No haptics.** Flick_Feedback uses only a flash and a sound. The brief names those two, and iPhone has no `navigator.vibrate`, so a haptic cue would not work on every phone.
- **Flash_Limiter window.** The window is a sliding 1 s window measured with the Phone clock. A fixed window would allow a burst of 6 flashes across a window boundary. The sliding window keeps the rule of 3 flashes per second in every case.
- **Hop_Duration.** The Hop lasts 0.25 s. The brief leaves the length open, and 0.25 s is short enough to show a quick jump without hiding the next flick.
- **Hop lift.** A Hop uses the same lift height as a rules jump. The brief asks for a short free hop, and reusing the jump height keeps one visual for one jump.
- **Hop and snag.** A snagged ghost does not hop. The snag pose already shows the ghost leaning, and a hop on top of it would make the snag harder to read.
- **Hop time basis.** The Hop uses the round time of the Host's Receive_Time, the same clock the Screen uses for `time`. A new clock for the hop would drift from the rules.
- **Host view field.** The Last_Jump_Time is added as a per-ghost field of the Host view. A separate message would add a second path for the Screen to keep in step with the view.
- **Lobby stars.** The Star_List and its loop are removed. Only the stars are removed, so the rest of the lobby layout is unchanged.
- **Ghost badge eyes.** The Ghost_Badge eyes use the same numbers as `drawEyes`. Sharing one function between the Screen and the Phone would move code across the `games/` and `clients/` boundary, so the numbers are repeated.
- **Jump window widening.** The window is measured from the Receive_Time, as the brief says, so a slow network moves the Jump later in the window rather than dropping it.
- **Tests that depend on 0.3.** Every test that asserts 0.3, or a result that depends on the window, is updated in place. A test that only uses the value through the constant is left unchanged.
- **Checkpoint.** The checkpoint runs `npx tsc --noEmit` and `npx vitest --run` once, from the workspace root, in single-run mode.
