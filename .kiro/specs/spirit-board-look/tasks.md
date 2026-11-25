# Implementation Plan: spirit-board-look

The file paths in the tasks below are from before the folder move; the old → new map is at the top of `.kiro/specs/spirit-board/tasks.md` (task 24). The colour maths is now `kit/look/colour.ts`.

## Overview

The plan gives Spirit Board its finished look and sound in TypeScript, one small commit per task. It builds the pure core first: the Theme, the Motion_File, Blend, Ease, Intensity and the colour maths, then the Scene_Layout and the flash model with the Flash_Guard, then the motion paths, the Seat_Rows and the frame state (`screen-frame.ts`). Next come the Theme_Font files with their loader and the Game_Screen drawing: the hidden-element fix first, the page style, the `draw-*.ts` modules one by one, the Round_Host's Phantom list, and the switch to the new frame loop (which deletes `board-draw.ts`). A manual Look check against the reference pictures follows, so the user sees the new Game_Screen as early as the dependencies allow. Then come the two new Round_Host messages, the Phantom_Namer and the phone reducer, the `kit/outputs` additions, and the rest of the Game_Screen: the Ambience, the Lobby_Screen and the Round_Screen DOM. The Game_Phone follows: page style, Phone_Shell parts, Grant_Dots, join header, Role_Headers and each Role part, then the phone sounds and haptics. The plan ends with the source-text checks in `tests/`, the Look_Check checklist file and the Look_Check by the user.

After each task the PostTaskExec hook (`.kiro/hooks/auto-commit.sh`) runs `.kiro/hooks/check.sh` (exact dependency versions, `kit/` does not import `games/`, no trademarked names, `tsc --noEmit`, `vitest --run`) and commits only if every check passes. Each task is run by its own sub-agent (`run-task-groups.md`), so every task is self-contained and leaves the repo compiling with all tests green:

- Until task 11.11 the Game_Screen still draws with `board-draw.ts`. The new pure and `draw-*.ts` modules are tested on their own before that. Task 11.11 wires them in and deletes `board-draw.ts` and `board-draw.test.ts`, whose checks have moved to the new test files by then (design table "Existing tests that change").
- Task 7.1 adds `flicker` and `beat` to the `fxFrame` result and keeps `heartPulse` and `Fx.flickerUntil` for `board-draw.ts`. Task 11.11 removes the two old fields.
- Task 11.10 (the Round_Host's Phantom list) runs right before task 11.11, because the new frame loop passes `host.phantoms()` to `stepFrame`. It needs nothing from groups 14 and 16.
- `PAGE_CSS` in `look.ts` stays for the Game_Phone until task 20.1. The Game_Screen moves to `SCREEN_CSS` in task 11.2.
- `fonts.ts` (task 9.2) is first called by `installScreenLook` (task 11.2) and `installPhoneLook` (task 20.1).
- `phone-view.ts` reports `sting`, `whisper` and `intensity` from task 14.10 on. `phone.ts` ignores them until group 22.
- The colour-literal, font-name and number-literal checks of Requirements 1.2, 2.3 and 23.14 are added in group 24. Every earlier task already follows those rules for the code it writes; group 24 moves any remaining hit to `theme.ts` or `motion.ts`.
- Each new file that the design marks `(pure)` is added to `PURE_FILES` in `tests/spirit-board-files.test.ts` in the task that creates it, so spirit-board Requirement 13.2 covers it at once.

All code follows the steering and the design: no enums, namespaces or parameter properties; `import type` for types; relative imports end in `.ts`; unit tests sit next to the code. Game_Folder tests may import only `vitest`, `fast-check` and project files, so every check that reads files runs in `tests/`. Every property test uses fast-check with `{ numRuns: 100 }` or more, a `// Feature: spirit-board-look, Property N: <title>` comment, and a `describe` or `it` title that names the criteria it validates (Requirement 23.1). Every changed or replaced old test gets a title that names the criterion of this spec that replaces its checked behaviour (Requirement 23.3). `rules.ts` and the `board.ts` fields never change, apart from the Pointer_Range clamp of task 14.14 (Requirement 23.4), and no npm package is added (Requirement 23.5).

## Tasks

- [x] 1. Theme, Motion_File, Blend and Intensity
  - [x] 1.1 Add the Theme
    - Create `games/spirit-board/theme.ts` with `THEME` (`colours` with every entry of the design table "Theme colours" as `#rrggbb` or `#rrggbbaa`, and `fonts` with `body`, `caps`, `fallback` and `generic`) and `type Theme`, as in the design section "theme.ts"
    - The file has no import at all and holds only strings, arrays and nested plain objects; no other file uses it yet
    - _Requirements: 1.1, 1.3, 1.12_

  - [x] 1.2 Add the Motion_File and the new constants
    - `games/spirit-board/constants.ts`: add `INTENSITY_STEPS = 20`, `NOTICE_GAP_MS = 500`, `FLASH_SPAN_MS = 1000`, `FLASH_MAX_CYCLES = 3`, `FLASH_MIN_CHANGE = 0.1`, `FLASH_DARK_BELOW = 0.8`, `FLASH_FIELD_SHARE = 0.25`, `RED_SATURATED_SHARE = 0.8`, `RED_MEASURE_FACTOR = 320`, `RED_MIN_CHANGE = 20`
    - Create `games/spirit-board/motion.ts` with every constant of the design section "motion.ts (the Motion_File)", with its starting value; no import; add it to `PURE_FILES`
    - `games/spirit-board/motion.test.ts`: each constant equals its starting value (2.1); the Flame_Layer loops go outer > middle > core at both ends (2.9); `INTENSITY_EASE_MS ≤ JUMP_SCARE_MS` (3.14); `QR_CARD_TURN_DEG` and `CLUE_CARD_TURN_DEG` lie in their ranges; each Frenzy sound level is above its Calm level (12.8); `GLOW_CALM_LEVELS` has `GLOW_CALM_STEPS` entries in [0, 1]
    - _Requirements: 2.1, 2.9, 3.14, 12.8_

  - [x] 1.3 Add the Blend, Ease and cycle functions
    - Create `games/spirit-board/blend.ts` with `clamp01`, `blend`, `easeIntensity`, `advanceCycle` and `wrap01` as in the design section "blend.ts (pure)": exact ends for `blend`, NaN and ±Infinity handling, `easeIntensity` and `advanceCycle` return their input for a frame time that is not finite or ≤ 0; add it to `PURE_FILES`
    - `games/spirit-board/blend.test.ts` examples: `blend(10, 20, 0.5)` is 15; NaN, −Infinity and −1 give the Calm_Value, +Infinity and 2 give the Frenzy_Value (2.6, 2.7); one ease step of 300 ms from 0 toward 1 gives 0.5 and a long step stops at 1 (3.10); a changed loop length keeps the cycle position (2.8)
    - _Requirements: 2.4, 2.5, 2.6, 2.7, 2.8, 3.10_

  - [x] 1.4 Add property test for the Blend
    - Add `calmFrenzyArb` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/blend.test.ts`
    - **Property 1: Blend hits both ends and stays between them**
    - **Validates: Requirements 2.4, 2.5, 2.6, 2.7**

  - [x] 1.5 Add property test for continuous cycle positions
    - Test in `games/spirit-board/blend.test.ts`, with frame times (including 0, negative and non-finite) and loop lengths generated inline
    - **Property 2: Cycle positions stay continuous**
    - **Validates: Requirements 2.8, 7.8**

  - [x] 1.6 Add property test for the Ease
    - Test in `games/spirit-board/blend.test.ts`
    - **Property 4: Ease moves toward the target at a bounded speed**
    - **Validates: Requirements 3.10, 3.11**

  - [x] 1.7 Add the Intensity_Function
    - Create `games/spirit-board/intensity.ts` with `IntensityInput`, `letterPart`, `candlePart`, `intensityOf` and `toTwentieths` as in the design section "intensity.ts (pure)"; add it to `PURE_FILES`
    - `games/spirit-board/intensity.test.ts` examples, each with the criterion in its title: 0 in Lobby, Won and Lost (3.2); 0 at the Round start and at every Candle_Time from 45000 ms with 0 letters (3.3); 1 with one letter left at any Candle_Time (3.4); 45000 → 0, 22500 → 0.5, 0 and −5 → 1 with 0 letters (3.9); a NaN Candle_Time gives the Letter_Part (3.5); `toTwentieths` gives whole numbers 0 to 20
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9_

  - [x] 1.8 Add property test for the Intensity_Function
    - Add `intensityArgArb` (with NaN and ±Infinity Candle_Times) to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/intensity.test.ts` with deeply frozen arguments
    - **Property 3: Intensity matches its definition and never falls the wrong way**
    - **Validates: Requirements 3.1, 3.2, 3.4, 3.5, 3.6, 3.9**

  - [x] 1.9 Add the colour maths
    - Create `games/spirit-board/colour.ts` with `Rgba`, `parseHex`, `over`, `relLum`, `contrast`, `linearRgb`, `redShare`, `isSaturatedRed` and `redMeasure` as in the design sections "Module list" and "Red flash rule"; add it to `PURE_FILES`
    - `games/spirit-board/colour.test.ts` examples: every `THEME.colours` value parses with alpha in [0, 1] (1.3); `relLum` of black, white and mid grey and `contrast` of black on white (21:1); `over` at alpha 0 and 1; `linearRgb` on both sides of 0.04045; `redShare` and `redMeasure` of pure red (1 and 320), white (1/3 and 0) and black (0 and 0); `isSaturatedRed` true for `redEdge`, `danger` and `heart`, false for `glow`, `ember` and every flame colour (4.13)
    - _Requirements: 1.3, 4.5, 4.13_

  - [x] 1.10 Add property test for warm light below Saturated_Red
    - Add `underColourArb` (the under-colour lists of Property 41) to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/colour.test.ts`; a failure names the Theme entry, the under-colour, the opacity and the red share
    - **Property 41: Warm light and the uncounted red glows never reach Saturated_Red**
    - **Validates: Requirements 4.10, 4.13**

- [x] 2. Checkpoint - Theme, Motion_File, Blend and Intensity
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 3. Scene_Layout and the flash model
  - [x] 3.1 Add the Scene_Layout
    - Create `games/spirit-board/scene-layout.ts` with `Box`, `SceneLayout` (with `redEdgeW`), `sceneLayout(w, h)` and `lobbyCandlePlace(w, h)` and the layout constants, following the algorithm of the design section "scene-layout.ts (pure)"; no Phase input; add it to `PURE_FILES`
    - `games/spirit-board/scene-layout.test.ts` examples: at 1280 × 720 the scale is about 0.75 and at 1920 × 1080 about 1.14; the Heart is left of the Board and the Candle right of it with its base level with the Board's bottom (5.4); the Cost_Text box lies left of the Candle and clear of the Board (10.9); `redEdgeW` is `min(16 × scale, 24)`; inputs of 0, NaN and −Infinity give finite boxes with sizes ≥ 0 (5.11); `sceneLayout` takes no Phase (5.10)
    - _Requirements: 5.3, 5.4, 5.10, 5.11, 10.9_

  - [x] 3.2 Add property test for the Scene_Layout
    - Add `windowArb` and `smallWindowArb` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/scene-layout.test.ts`
    - **Property 11: Scene_Layout fits every part**
    - **Validates: Requirements 5.3, 5.4, 5.5, 5.11, 9.9**

  - [x] 3.3 Add the flash model
    - Create `games/spirit-board/flash-guard.ts` with `ScreenFlashKind`, `PhoneFlashKind`, `screenFootprint`, `phoneFootprint`, `countsAsFlash` and `startsInSpan`, as in the design section "flash-guard.ts (pure): flash model and Flash_Guard": footprints come from `colour.ts`, the Theme colours, the level ranges of `motion.ts` and the Scene_Layout boxes; a dark effect whose largest change reaches 0.1 gets its whole box; add it to `PURE_FILES`
    - `games/spirit-board/flash-guard.test.ts` examples: a wrong Lock frame (wrong flash plus Candle_Flicker) counts as no Flash_Cycle at 1280 × 720 and 1920 × 1080 (4.7); the scare and a Blackout count (4.7); a dark effect whose colour is changed to white in a test copy of the Theme gets its whole box (4.7); `startsInSpan` counts by `t < floor(c) + 1000`; the Glow and the Board_Light have no kind (4.10)
    - _Requirements: 4.5, 4.7, 4.10_

  - [x] 3.4 Add property test for dark effects
    - Add `levelPairArb` (per dark effect) to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/flash-guard.test.ts`
    - **Property 39: Dark effects stay under the counted change**
    - **Validates: Requirements 4.7, 4.1, 4.2**

  - [x] 3.5 Add the red model
    - `flash-guard.ts`: `RedPart`, `ScreenRedKind`, `PhoneRedKind`, `screenRedParts`, `phoneRedParts`, `fieldCover` (the grid-corner upper bound) and `countsAsRedFlash`, as in the design subsection "Red flash rule"; a red footprint is 0 when no level pair gives a Saturated_Red with a change above 20
    - `flash-guard.test.ts` examples: a frame with a Beat and a wrong Lock flash counts as no Red_Flash_Cycle at 1280 × 720 and 1920 × 1080 (4.11); the scare and a Blackout count as red (4.13); the Heart glow and the Crack glow have red footprint 0 (4.13); the Red_Edge colour at the Frenzy peak is a Saturated_Red with a Red_Measure change above 20 (4.14); the Heart_Button pulse and, with Medium and Keeper, the Flash count on the phone (4.12)
    - _Requirements: 4.5, 4.11, 4.12, 4.13, 4.14_

  - [x] 3.6 Add property test for the area limits
    - Add `boxSetArb` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/flash-guard.test.ts`, with a brute-force 1-pixel field scan for the `fieldCover` bound
    - **Property 38: Small bright and red effects stay under the counted area**
    - **Validates: Requirements 4.1, 4.7, 4.11, 4.13**

  - [x] 3.7 Add the Screen Flash_Guard
    - `flash-guard.ts`: `ScreenFlash`, `ScreenFlashInput` and `screenFlashFrame` as in the design subsection "Screen guard": this frame's kinds always start; one start and one red start at most per frame; a due Blackout dip starts only when both start lists keep room for it and, while Playing, for a jump scare; no dip outside Playing; nothing else is skipped
    - `flash-guard.test.ts` examples: a Blackout due in a span that already holds 2 counted starts is skipped and the next one keeps its planned time (4.8); with a test layout whose Red_Edge band is 4 times wider, Beat frames count as red, a due Blackout is skipped after two of them, and every Beat's kinds still start (4.8, 4.11); no Blackout outside Playing (12.10); with the starting values no Blackout is skipped over a long run of Blackouts and Beats (4.8)
    - _Requirements: 4.1, 4.6, 4.8, 4.11, 12.10_

  - [x] 3.8 Add the phone flick gate
    - `flash-guard.ts`: `FlickGate` and `flickGate` as in the design subsection "Phone flick gate": a due flick starts when none started in the last `FLASH_SPAN_MS`, else waits; a second due flick merges with the waiting one
    - `flash-guard.test.ts` examples: a flick due 500 ms after the last one waits and starts at the first call at 1000 ms (4.9); two due flicks while one waits give one flick (4.9); flicks 1300 ms apart pass at once
    - _Requirements: 4.2, 4.9_

- [x] 4. Checkpoint - Scene_Layout and the flash model
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 5. Motion paths and Seat_Rows
  - [x] 5.1 Add the room motions
    - Create `games/spirit-board/motion-paths.ts` with `Cycles`, `loopLengths`, `fogOffset`, `fogOpacity` and `dustMotes`, as in the design section "motion-paths.ts (pure)" (Fog legs with the hashed Frenzy length, cosine offset; 5 Dust_Motes, each at most 3 units in radius); add it to `PURE_FILES`
    - `games/spirit-board/motion-paths.test.ts` examples: the Calm Fog drifts 200 units over 28 s and back (7.2); the Frenzy leg lies in 7–9 s; the Fog opacity is the Blend of its two values (7.2); `dustMotes` gives 5 motes that each rise 90 units over 9 s at every Drawn_Intensity (7.3)
    - _Requirements: 7.2, 7.3_

  - [x] 5.2 Add property test for a room that is never still
    - Test in `games/spirit-board/motion-paths.test.ts`
    - **Property 17: The room is never still**
    - **Validates: Requirements 7.4**

  - [x] 5.3 Add the flame, Glow, Smoke_Wisp and Candle_Flicker paths
    - `motion-paths.ts`: `flameShape`, `glowLevel` (Calm step curve, Frenzy smooth curve, one shared cycle), `smokeWisps` (Calm and Lost timing), `FlickerState` and `flickerLevel` (fall, low, rise; a restart during the rise holds the level), as in the design
    - `motion-paths.test.ts` examples: flame layer ranges at Drawn_Intensity 0 and 1, size 100 % and 80 %, lean 0° and 6–26° (10.3); one Smoke_Wisp every 5 s rising 80 units and fading (10.5); Lost wisps every 3 s rising 150 units over 6 s, at most two at once (10.8); `flickerLevel` dips to 0.3 or less and is back to 1 at `until` (10.6)
    - _Requirements: 7.6, 10.3, 10.4, 10.5, 10.6, 10.8_

  - [x] 5.4 Add property test for the Glow range
    - Test in `games/spirit-board/motion-paths.test.ts`
    - **Property 22: The Glow stays in its range**
    - **Validates: Requirements 10.4**

  - [x] 5.5 Add property test for the Candle_Flicker dip
    - Test in `games/spirit-board/motion-paths.test.ts`, with trigger sequences and frame times generated inline
    - **Property 10: A Candle_Flicker dips once and comes back**
    - **Validates: Requirements 10.6, 4.6**

  - [x] 5.6 Add the shake, jitter, tremble, Crack, Wood_Face and Blackout paths
    - `motion-paths.ts`: `boardShake`, `letterJitter`, `pointerTremble` (amplitude × a two-sine wave bounded by 1, Frenzy loop lengths), `JitterLetter`, `pickJitter`, `crackPaths` (mulberry32 from `random.ts`, seeded from `startedAt`), `woodFaceLevel` and `blackoutPlan` (one dip per Blackout), as in the design
    - `motion-paths.test.ts` examples: all offsets are 0 at Drawn_Intensity 0 (12.2); `woodFaceLevel` follows the keys 0, 85, 25, 95, 0 % over 3.4 s (12.6); the first Blackout comes at least 3800 ms after the Round start (12.7)
    - _Requirements: 12.1, 12.2, 12.3, 12.5, 12.6, 12.7, 12.11_

  - [x] 5.7 Add property test for shake, jitter and tremble bounds
    - Test in `games/spirit-board/motion-paths.test.ts`
    - **Property 18: Shake, jitter and tremble stay within their Blends**
    - **Validates: Requirements 9.6, 12.2, 12.11**

  - [x] 5.8 Add property test for per-Round picks
    - Test in `games/spirit-board/motion-paths.test.ts`
    - **Property 19: Per-Round picks depend only on the seed**
    - **Validates: Requirements 12.3, 12.5**

  - [x] 5.9 Add property test for the Blackout plan
    - Test in `games/spirit-board/motion-paths.test.ts`
    - **Property 20: Blackouts follow their plan**
    - **Validates: Requirements 12.7**

  - [x] 5.10 Add the pulse, glow, ghost and ember paths
    - `motion-paths.ts`: `heartPulse`, `heartGlowLevel`, `redEdgeLevel` and `redEdgeColour(t, beats, i)`, `crackGlowLevel`, `wrongFlashLevel`, `ghostRise` (smoothstep rise, then the float from its middle point) and `emberLevel`, as in the design sections "motion-paths.ts (pure)" and "Red flash rule"
    - `motion-paths.test.ts` examples: a Heart_Pulse reaches its peak and is back to scale 1 and resting glow within 300 ms of the Beat (11.3); the Red_Edge_Pulse and the Crack glow follow each Beat for 300 ms (12.5); `ghostRise` at 0, 1200 and 2400 ms, and the float stays within 60 ± 7 (13.1, 13.7); the Wick_Ember pulses once every 1.8 s (10.8)
    - _Requirements: 10.8, 11.3, 12.1, 12.5, 13.1, 13.7, 13.8_

  - [x] 5.11 Add property test for the Ghost_Figure rise
    - Test in `games/spirit-board/motion-paths.test.ts`
    - **Property 24: The Ghost_Figure rises, then floats**
    - **Validates: Requirements 13.1, 13.7, 13.8**

  - [x] 5.12 Add property test for the Red_Edge_Pulse alone
    - Add `beatTimesArb`, `wrongLockTimesArb` and `drawnIPathArb` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/flash-guard.test.ts`, using `redEdgeColour` and the `red-edge` and `wrong-flash` parts with no guard
    - **Property 40: The Red_Edge_Pulse alone keeps the red flash limit**
    - **Validates: Requirements 4.14, 4.13**

  - [x] 5.13 Add the Seat_Row list
    - Create `games/spirit-board/seat-rows.ts` with `SeatRow`, `PhantomView` and `seatRows(players, phantoms)` as in the design section "Lobby_Screen: lobby-view.ts and seat-rows.ts"; add it to `PURE_FILES`
    - `games/spirit-board/seat-rows.test.ts` examples: an empty list gives four empty rows (6.5); a Player in Slot 6 adds one row after Slot 4 (6.5); `"dropped"` and `"unknown"` statuses are kept (6.6, 6.14); only `live` Players get `phantom: true` (6.16); a Player in `gone` is left out (15.8)
    - _Requirements: 6.5, 6.6, 6.14, 6.16, 15.8_

  - [x] 5.14 Add property test for the Seat_Rows
    - Add `playerListArb` with `live` and `gone` sets to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/seat-rows.test.ts`
    - **Property 26: Seat_Rows list the seats as specified**
    - **Validates: Requirements 6.5, 6.6, 6.14, 6.16, 15.8**

- [x] 6. Checkpoint - motion paths and Seat_Rows
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 7. Frame state (`games/spirit-board/screen-frame.ts`)
  - [x] 7.1 Report flicker triggers and Beats from fxFrame
    - `games/spirit-board/screen-fx.ts`: `FxFrame` gets `flicker: boolean` (this frame's reports trigger a Candle_Flicker) and `beat: number | null` (the latest Beat newly reached in this frame, only while Playing), as in the design section "screen-fx.ts (pure)"; `heartPulse` and `Fx.flickerUntil` stay until task 11.11, because `board-draw.ts` still reads them
    - `screen-fx.test.ts` cases: a wrong Lock and an Off_Beat_Tap report give `flicker` in the frame that drains them (10.6, 4.6); a frame that passes several Beats gives one `beat`, the latest (11.2); no `beat` outside Playing (11.5, 11.6); a Lost report gives no `flicker`
    - _Requirements: 4.6, 10.6, 11.2, 11.5, 11.6_

  - [x] 7.2 Add the frame state and the base scene
    - Create `games/spirit-board/screen-frame.ts` with `FrameInput`, `FrameOut`, `FrameState`, `RoundLook`, `SceneFrame`, `DomFrame`, `ScenePart`, `initialFrameState`, `scenePartsFor` (the Phase table) and `stepFrame` steps 1, 2, 3, 6 and 7 of the design section "Frame loop on the Game_Screen": layout only when the window size changes, one Intensity and one Drawn_Intensity per frame (the target itself on a new Round's first frame), cycle positions, and a `SceneFrame` for the room, Fog, Dust_Motes, Lobby_Candle, Board, letters (Dark_Letter look by `litUntil`), YES and NO, blanks, Spelled_Letters, hold mark, Planchette on the smoothed Pointer, resting Heart, Candle (wax, flame, Glow, Board_Light, Smoke_Wisps, Stub), Cost_Text, and the Ambience and heart levels; add it to `PURE_FILES`
    - Move `holdMark` and `candleFraction` from `board-draw.ts` into `screen-frame.ts`; `board-draw.ts` imports them from there
    - Add `MAX_FRAME_MS = 100` to `games/spirit-board/constants.ts`; `stepFrame` caps the frame time with `min(now − prev.at, MAX_FRAME_MS)` before it uses it for `easeIntensity` and every `advanceCycle` (design "Frame time"); `blend.ts` stays as it is
    - `games/spirit-board/screen-frame.test.ts` examples: `scenePartsFor` for each Phase, the scare on and off (5.1, 13.3, 14.3, 14.4, 14.5, 14.6, 14.7, 15.1); the first frame of a new Round has the target Drawn_Intensity, the Pointer start position, full wax and an empty blanks row (3.13, 9.5, 15.4, 15.5); a resize lays out again in the next frame and keeps the Round_State and the cycle positions (5.6); the Dark_Letter look starts in the first frame at `litUntil` (8.9); the Cost_Text lies in its box (10.9); after a 10000 ms gap the Drawn_Intensity moves by at most `MAX_FRAME_MS ÷ INTENSITY_EASE_MS`, and a 50 ms gap is used as it is (3.15)
    - _Requirements: 2.8, 3.7, 3.8, 3.12, 3.13, 3.15, 5.1, 5.6, 5.7, 7.1, 7.2, 7.3, 8.1, 8.7, 8.8, 8.9, 8.10, 8.11, 9.5, 10.1, 10.2, 10.3, 10.4, 10.7, 10.9, 11.1, 13.3, 14.3, 14.4, 14.5, 14.6, 14.7, 15.1, 15.4, 15.5, 22.4_

  - [ ]* 7.3 Add property test for the blanks row
    - Add `frameSeqArb` (frame gaps 0 to 1500 ms, window sizes, Round_States from `startRound` stepped by the Rules) to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/screen-frame.test.ts`; this replaces the `board-draw.test.ts` case "blanks (5.8)"
    - **Property 13: The blanks row shows exactly the Spelled_Letters**
    - **Validates: Requirements 8.7, 8.8**

  - [ ]* 7.4 Add property test for Dark_Letters
    - Test in `games/spirit-board/screen-frame.test.ts`; this replaces the Dark_Letter cases of the `board-draw.test.ts` block "what the screen shows"
    - **Property 14: Dark_Letters are dull only when unlit**
    - **Validates: Requirements 8.9, 8.10**

  - [ ]* 7.5 Add property test for the hold mark
    - Test in `games/spirit-board/screen-frame.test.ts`; this replaces the `board-draw.test.ts` case "hold mark (5.7)"
    - **Property 15: The hold mark fills from the bottom**
    - **Validates: Requirements 8.11**

  - [ ]* 7.6 Add property test for the wax
    - Test in `games/spirit-board/screen-frame.test.ts`, with Candle_Times including negative, NaN and ±Infinity; this replaces the `board-draw.test.ts` case "Candle (8.8)"
    - **Property 21: The wax shows the Candle_Time**
    - **Validates: Requirements 10.2, 10.7**

  - [x] 7.7 Add feedback and the Intensity effects to stepFrame
    - `screen-frame.ts`: steps 4 and 5 of the design: `fxFrame` drains the reports; the wrong Lock flash, the Candle_Flicker (start or restart of `FlickerState`), the Cost_Text and the Heart_Pulse (scale and glow, at the Blends of the starting frame) start in this frame; the Red_Edge_Pulse and Crack glow follow each Beat; `screenFlashFrame` records the counted starts and decides each due Blackout from the per-Round `RoundLook` plan; the `SceneFrame` gets the Board_Shake, Letter_Jitter (the 17 picked letters only), Pointer_Tremble, Cracks, Wood_Face (`woodFaceLevel × drawnI`), Red_Edge_Pulse and Blackout, all at this frame's `drawnI`; `sounds` lists `"heart"` (with its level), `"wrong"` and `"scare"`
    - `screen-frame.test.ts` examples: the wrong flash starts in the first frame after its report, lasts `WRONG_FLASH_MS` and then the field looks as before (8.12); a Heart_Pulse starts in the same frame as the `"heart"` sound (11.2); no Crack, Wood_Face, Red_Edge_Pulse or Blackout at Drawn_Intensity 0 (12.2); a running Heart_Pulse stops at scale 1 in the first Won or Lost frame (11.5, 11.6); the Board_Shake moves the Board parts and not the Heart, Candle or Red_Edge_Pulse (12.4)
    - _Requirements: 4.6, 4.8, 8.12, 9.6, 10.6, 11.2, 11.3, 11.4, 11.5, 11.6, 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.10, 12.12, 19.4_

  - [ ]* 7.8 Add property test for an unchanged Round_State
    - Test in `games/spirit-board/screen-frame.test.ts` with deeply frozen `view.state`
    - **Property 6: Frames never change the Round_State**
    - **Validates: Requirements 9.7, 12.9, 22.5**

  - [ ]* 7.9 Add property test for the Candle_Flicker scope
    - Test in `games/spirit-board/screen-frame.test.ts`; this replaces the `board-draw.test.ts` case "Candle_Flicker (8.15)" together with Property 10
    - **Property 9: A Candle_Flicker changes only the flame**
    - **Validates: Requirements 4.3, 4.4, 4.10**

  - [ ]* 7.10 Add property test for letter places
    - Test in `games/spirit-board/screen-frame.test.ts`
    - **Property 12: Letters sit on their fields**
    - **Validates: Requirements 5.7, 8.2, 12.12**

  - [ ]* 7.11 Add property test for the Heart_Pulse
    - Test in `games/spirit-board/screen-frame.test.ts`; this replaces the "heart enlarges" case of the `board-draw.test.ts` block "what the screen shows"
    - **Property 23: The Heart pulses once per Beat**
    - **Validates: Requirements 11.1, 11.2, 11.3**

  - [ ]* 7.12 Add property test for the Planchette place
    - Test in `games/spirit-board/screen-frame.test.ts`
    - **Property 37: The Planchette sits on the drawn Pointer**
    - **Validates: Requirements 9.2**

  - [x] 7.13 Add the Won and Lost looks to stepFrame
    - `screen-frame.ts`: `ends` (`wonAt`, `scareFrom`); Won: Ghost_Figure from `ghostRise`, dimmed letters, Ghost_Name in the blanks, Won text below it, Planchette fading over 2.4 s; Lost: the scare only while it shows, then the Lost room and wood, the Intensity-0 Board, letters faded to `lostLetter`, the Lost Ghost_Name, "The candle died", the dimmed Planchette, the dull Heart, the Stub with Wick_Ember and Lost Smoke_Wisps; the Ambience level is 0 while the scare shows; `RoundLook` and every end animation are dropped on the first Lobby frame
    - `screen-frame.test.ts` examples: the Ghost_Figure starts at opacity 0 in the first Won frame (13.1); the Won text uses `WON_TEXT_PREFIX` and the name (13.3); the first frame after the scare shows the Lost look and `dom` shows "Play again" (14.8); no "The candle died" during the scare (14.6); a Won → Lobby frame draws none of the parts of 15.1 and the normal room colour (15.2, 15.6); a resize in Won keeps the rise point (13.9); these replace the `board-draw.test.ts` blocks "ghost reveal on Won (9.4)", "what the screen shows" (Ghost_Name in Won and Lost) and "Cost_Text (8.17, 8.18)", whose new titles name 13.1, 13.3, 14.5, 14.6 and 10.9
    - _Requirements: 9.8, 11.5, 11.6, 13.1, 13.2, 13.3, 13.5, 13.7, 13.9, 14.1, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 15.2, 15.6, 19.9_

  - [ ]* 7.14 Add property test for one Drawn_Intensity per frame
    - Test in `games/spirit-board/screen-frame.test.ts`, over frame sequences through every Phase
    - **Property 5: One Drawn_Intensity per frame drives every Blend**
    - **Validates: Requirements 3.7, 3.8, 3.12, 7.2, 10.3, 12.1, 12.6, 19.3, 19.4, 19.9, 22.4**

  - [ ]* 7.15 Add property test for where red shows
    - Test in `games/spirit-board/screen-frame.test.ts`
    - **Property 16: Red shows only where allowed**
    - **Validates: Requirements 8.13**

  - [ ]* 7.16 Add property test for the Ghost_Figure box
    - Test in `games/spirit-board/screen-frame.test.ts`
    - **Property 25: The Ghost_Figure covers no text it must not cover**
    - **Validates: Requirements 13.4**

  - [x] 7.17 Add property test for the Game_Screen flash limit
    - Add `screenRunArb` (1 to 3 Rounds driven by the real Rules, as in the design section "Generators") to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/flash-guard.test.ts`, folding `stepFrame` and counting each frame's starts on both lists
    - **Property 7: The Game_Screen never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms**
    - **Validates: Requirements 4.1, 4.6, 4.7, 4.8, 4.11, 4.13, 10.6, 12.10**

  - [x] 7.18 Add property test for long frame gaps
    - Test in `games/spirit-board/screen-frame.test.ts`, with frame gaps from 0 to 60000 ms generated inline (hidden tab, laptop sleep), no new Round inside the step
    - **Property 42: A long frame gap never makes the Drawn_Intensity jump**
    - **Validates: Requirements 3.15, 3.7, 2.8**

- [x] 8. Checkpoint - frame state
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 9. Fonts
  - [x] 9.1 Download the Theme_Font files and the licence text
    - Follow the design section "Font files and the font download task". The source is the Google Fonts repository, family folders for IM Fell English and IM Fell English SC. Pick one fixed commit of that repository and fetch, with `curl -fL` or a short `node -e` script using the built-in `fetch`, the raw files of that commit: the regular TTF of IM Fell English (not its italic file), the TTF of IM Fell English SC, and the `OFL.txt` of each folder. No npm package
    - Save them in `clients/public/fonts/` as `IMFeENrm28P.ttf`, `IMFeENsc28P.ttf` and `OFL.txt` (one copy if the two licence texts are byte-equal, else both texts in full, the IM Fell English text first)
    - Check before saving: each TTF starts with the bytes `00 01 00 00`; its `name` table, read by a short Node script with `node:fs` only, gives the face's family name (case-insensitive); `git hash-object` of each of the four fetched files equals the blob hash the repository lists for that path at that commit; `OFL.txt` contains "SIL Open Font License" and a line that starts with "Copyright"
    - If a check fails or the licence has no "Copyright" line, stop and tell the user (design "Risks")
    - The hook names the commit after the task, so give the source commit id in the task report for the user
    - No code changes; the files are not loaded yet
    - _Requirements: 1.4, 1.7, 23.12_

  - [x] 9.2 Add the font loader
    - Create `games/spirit-board/fonts.ts` with `FONT_FILES` and `loadThemeFonts(doc, fetchBytes)` as in the design section "fonts.ts": fetch the bytes from the page's own origin, `new FontFace(THEME.fonts.x, bytes)`, `load()`, then `doc.fonts.add(face)`; every failure is caught and ignored
    - `games/spirit-board/fonts.test.ts` with fake `FontFace` and `fonts`: nothing is added before `load()` resolves (1.5); a failed fetch, a failed `load()` or a missing `FontFace` adds nothing and throws nothing (1.10); both paths are root-relative (1.8)
    - _Requirements: 1.4, 1.5, 1.8, 1.10_

- [x] 10. Checkpoint - fonts
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 11. Game_Screen drawing
  - [x] 11.1 Fix the old end text showing on the Lobby
    - `games/spirit-board/look.ts`: start `PAGE_CSS` with `[hidden] { display: none !important; }`, so `canvas.board { display: block }` no longer beats the `hidden` attribute and the old end text no longer shows after "Play again"
    - `look.test.ts`: the CSS starts with the `[hidden]` rule (15.3); `screen.test.ts`: after Play again the Board canvas has `hidden` in the Lobby (15.3)
    - _Requirements: 15.3_

  - [x] 11.2 Add the Theme variables and the Game_Screen page style
    - `look.ts`: `themeVars()` (every Theme colour as `--c-<name>`, `--f-body` and `--f-caps`, the CSS Motion_Values as `--m-<name>` with units, and `--signal-flash-bg`, `--away-bg`, `--away-fg`), `fontStack(primary)` from `THEME.fonts`, and `SCREEN_CSS`: `[hidden]` rule first, only `var(--…)` for colours, fonts, times, angles, scales and opacities; controls with a dark fill, thin gold border, Theme text colour, focus outline and dimmed disabled look with no glow
    - `screen.ts`: export `installScreenLook(doc)` (sets every variable on `<html>`, adds one `<style>` with `SCREEN_CSS`, starts `loadThemeFonts` with a same-origin fetch); `mountSpiritBoardScreen` stops adding `PAGE_CSS`; `clients/screen/spirit-board.ts` calls `installScreenLook(document)` before `startScreenShell`
    - `clients/spirit-board/index.html` and `clients/spirit-board/phone/index.html`: empty `#app`; the `<body style="background:#07060a">` stays
    - `look.test.ts`: every `var(--…)` in `SCREEN_CSS` has an entry in `themeVars()`; both stacks come from `THEME.fonts` (1.1, 1.4); "uses the dark page background" now reads `THEME.colours.room` (1.3); "loads no other stylesheet" still passes (1.9); `tests/spirit-board-files.test.ts`: the background check compares each page's body background to `THEME.colours.room` (1.13, 23.15)
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.9, 1.13, 6.9, 6.10, 15.3, 23.15_

  - [x] 11.3 Add the Candle drawing
    - Create `games/spirit-board/draw-candle.ts` with the extended `Ctx2D` type of the design section "Drawing modules (draw-*.ts)" (exported for the other draw files; `board-draw.ts` keeps its own until 11.11) and the drawing of wax, drips, dish, the three Flame_Layers on the blue base (gradient soft edge, no `ctx.filter`), Glow, Smoke_Wisps, Stub, Wick_Ember and Cost_Text from the `SceneFrame`, in Theme colours and the Theme font stacks
    - _Requirements: 1.6, 10.1, 10.3, 10.5, 10.7, 10.8, 10.9_

  - [x] 11.4 Add the room drawing
    - Create `games/spirit-board/draw-room.ts`: room colour (normal or Lost), Fog, Dust_Motes, Board_Light (radial light from the flame, 0 beyond `BOARD_LIGHT_REACH`; round the Lobby_Candle in the Lobby) and the Lobby_Candle with the flame drawing of `draw-candle.ts`
    - _Requirements: 7.1, 7.6, 7.7, 14.3_

  - [x] 11.5 Add the Board drawing
    - Create `games/spirit-board/draw-board.ts`: inside the Board_Shake transform, the wood panel with a grain image cached per layout, the double brass border, Cracks, Wood_Face, hold mark, wrong flash, letters (each with its jitter offset, glow images cached per layout and font load), YES and NO, the moon ornament, the divider with its diamond, blanks, Spelled_Letters, and the Won and Lost Ghost_Name letters; no frame round any Letter_Field
    - _Requirements: 1.6, 5.7, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.11, 8.12, 12.4, 22.6_

  - [x] 11.6 Add the Planchette drawing
    - Create `games/spirit-board/draw-planchette.ts`: shadow, wooden teardrop body, brass ring, Glass_Window and engraved arrow, sized in Board units (132 × 168, window radius 48, centre 54 below the top, after tasks 13.4 and 13.9), upright, at the `SceneFrame` place with the shake and tremble offsets
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 11.7 Add the Heart drawing
    - Create `games/spirit-board/draw-heart.ts`: the Heart (110 × 100 units at scale 1) over its glow, at the frame's scale and glow level, in `heart` or `heartDull`, with no glow when dull
    - _Requirements: 11.1, 11.3, 11.6_

  - [x] 11.8 Add the Red_Edge_Pulse and Blackout drawing
    - Create `games/spirit-board/draw-effects.ts`: the Red_Edge_Pulse in four bands of width `redEdgeW` along the window edges, outside the Board_Shake, and the Blackout over the whole window at the frame's depth
    - _Requirements: 12.1, 12.7_

  - [x] 11.9 Add the end drawing
    - Create `games/spirit-board/draw-ends.ts`: the Ghost_Figure (tall, see-through, dark eyes and mouth, torn lower edge fading to 0), the Won text in pale white-violet italics, "The candle died" in large cream small capitals, and the jump scare face moved from `board-draw.ts` in Theme colours (`board-draw.ts` and `screen.ts` import it from here until 11.11)
    - _Requirements: 13.2, 13.3, 14.1, 14.6_

  - [x] 11.10 Let the Round_Host report its Phantoms
    - `round-host.ts`: `phantoms(): PhantomView` with `live` (own Phantoms that joined and were not kicked or closed) and `gone` (every id this page kicked), as in the design section "round-host.ts (pure)"; the Phantoms send nothing new
    - `round-host.test.ts` examples: a Phantom is `live` once joined (16.10); after Play again its id is in `gone` and not in `live` (15.8, 16.10); a Phantom whose join was rejected is in neither
    - _Requirements: 15.8, 16.10_

  - [x] 11.11 Switch the Game_Screen to the new frame loop
    - `screen.ts`: one full-window scene canvas under the DOM (`position: fixed; inset: 0`, resized to `innerWidth × devicePixelRatio` in the frame), one `requestAnimationFrame` loop that reads the window size, calls `stepFrame`, draws with the `draw-*.ts` modules in the design's order, updates the DOM and plays the frame's sounds; no resize handler; the link handlers and `host.onReport` only store state; the jump scare keeps its own full-page canvas on top; the Lobby DOM parts and the shell's player list are hidden outside the Lobby
    - Delete `games/spirit-board/board-draw.ts` and `games/spirit-board/board-draw.test.ts` (their checks now live in `screen-frame.test.ts`, `motion-paths.test.ts` and the `draw-*.test.ts` files); remove `heartPulse` and `Fx.flickerUntil` from `screen-fx.ts` and its tests
    - `screen.test.ts`: link events draw nothing until a frame (22.1, 22.2); the player list cases for Won and Lost now check that the Round_Screen hides the player list (5.1); the frame draws the scene from `stepFrame` and plays its sounds only while `audio.isRunning()` (19.5)
    - _Requirements: 3.7, 3.12, 5.1, 5.6, 9.4, 9.5, 14.1, 15.1, 19.5, 22.1, 22.2, 22.3, 22.4, 22.5_

  - [ ]* 11.12 Add the drawing tests with a fake context
    - Optional. Tests for the `draw-*.ts` files of tasks 11.3 to 11.9; each uses a fake context, and the requirement numbers are the checks of the task it came from
    - `games/spirit-board/draw-candle.test.ts` with a fake context: no flame, Glow or Board_Light at Candle_Time 0 (10.7); the Cost_Text font is set from the Theme stack and measured each frame (1.6); no number for the Candle_Time is drawn (10.1)
    - `games/spirit-board/draw-room.test.ts` with a fake context: the room fills the window first; the Lost room colour is used only when the frame says so (14.3)
    - `games/spirit-board/draw-board.test.ts` with a fake context: letters are drawn at the `SceneFrame` places in the Theme body stack, measured each frame (1.6, 5.7); no rectangle outline per Letter_Field (8.3); the grain image is made once per layout (22.6)
    - `games/spirit-board/draw-planchette.test.ts` with a fake context: the shadow is drawn before the body; the window centre is the given place (9.2)
    - `games/spirit-board/draw-heart.test.ts` with a fake context: the glow is drawn under the Heart; the dull Heart draws no glow (11.6)
    - `games/spirit-board/draw-effects.test.ts` with a fake context: nothing is drawn at level 0 (12.2); the bands lie inside `redEdgeW` of the edges
    - `games/spirit-board/draw-ends.test.ts` with a fake context: the Ghost_Figure opacity stays below 1 (13.2); the Lost text uses the caps stack (14.6); the scare face fills the given size (14.1)

- [x] 12. Checkpoint - Game_Screen drawing
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 13. Look check vs the reference pictures (the user's look checks are done; the fixes below came from them)
  - The user has run the look check: they started the Server and the Vite dev server, played Rounds with Phantoms in the empty seats, and compared the running Game_Screen with the reference pictures (the Board, the Candle, the Heart, the Planchette, the effects as the Intensity rises, and the Won and Lost looks). The Lobby_Screen, the Round_Screen DOM, the Game_Phone and the new sounds come in later groups and were not part of this check.
  - Sub-tasks 13.1 to 13.7 are the seven fixes from that first check. Sub-tasks 13.8 to 13.12 are five more fixes from a second look at the running Game_Screen (the Lost and Won end looks, the Planchette, a bigger Board, the jump scare and the Frenzy effects). All twelve are described in the design subsection "Look check fixes (task 13)" in the section "Drawing modules (draw-*.ts)". Run them in order. Task 13 is ticked after 13.12. Tasks 13.8 to 13.12 run before group 22.
  - No later task starts until task 13 is done.

  - [x] 13.1 Fix the Red_Edge_Pulse and Blackout size on Retina screens
    - `games/spirit-board/draw-effects.ts`: `drawRedEdge` and `drawBlackout` get a `dpr` argument and call `setTransform(dpr, 0, 0, dpr, 0, 0)` instead of the identity transform, then fill the window in CSS pixels (`w × h`); check `drawScare` the same way and replace any identity `setTransform` with the dpr transform, placing its image in CSS pixels
    - Update the callers in the game screen (`games/spirit-board/screen.ts`) to pass the same `dpr` it used to size the canvas
    - `games/spirit-board/draw-effects.test.ts` (create it if missing): add ONE test with a recording `Ctx2D` and `dpr` 2: the last `setTransform` before each fill is `(2, 0, 0, 2, 0, 0)` and the filled rectangle is `w × h` in CSS pixels. This is the only sub-task of 13.1 to 13.7 that adds a new test
    - Existing tests that the change breaks are updated; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 12.5, 12.7; design subsection "Look check fixes (task 13)", item 1_

  - [x] 13.2 Make the Board bigger and centred, with warm candle-lit wood and gold letters
    - `games/spirit-board/scene-layout.ts` (`sceneLayout`): a bigger Board whose centre is the centre of the window (apart from the Corner_Title and Round_Status_Line strips; task 13.10 later centres the whole group of Heart, Board and Candle instead), kept inside the Planchette's 15-unit margin of the window
    - `games/spirit-board/draw-board.ts`: the cached wood image gets a lighter area on the Candle side, darker edges (vignette) and visible grain lines; the letters are gold with a soft glow from the cached per-letter glow canvas; gold and glow stay fixed per layout and per font load
    - `games/spirit-board/theme.ts`: add or change the Board gold, glow and wood colours; no colour literal in the draw code
    - No new test; existing tests that the change breaks are updated to the new look; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 5.3, 5.4; design subsection "Look check fixes (task 13)", item 2_

  - [x] 13.3 Make the Candle rounder with wax drips, a brass dish and a warm glow
    - `games/spirit-board/draw-candle.ts`: a rounder body (rounded top, slight bulge), wax drips at the top edge, a brass dish holder under it and a bigger flame; the flame still uses `flameLevel`; sizes come from `motion.ts` or `THEME`, not the draw code
    - `games/spirit-board/draw-room.ts`: the Glow is a warm radial gradient that lights the room and the Board's right side (the Board_Light centre stays on the flame and its reach covers the right side of the Board); the Glow is still drawn with `glowLevel`
    - No new test; existing tests that the change breaks are updated to the new look; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 10.3, 10.4; design subsection "Look check fixes (task 13)", item 3_

  - [x] 13.4 Make the Planchette a bigger teardrop with a glass window
    - `games/spirit-board/draw-planchette.ts`: a teardrop, bigger than before, with the brass rim (task 13.9 gives it its final look: a wood gradient, a dark outline and a brass lens ring); a clear glass window at the round end that shows the letter under it (nearly transparent with a thin highlight, so the Board letter stays visible); the shadow is drawn first and its blur plus offset stays at most 15 Scene_Units, inside the 15-unit margin; the Board_Shake and Pointer_Tremble transforms are unchanged (Changed by the spirit-board-kit-look spec (Requirement 4.3): the final Planchette look is now the Planchette_Shape.)
    - No new test; existing tests that the change breaks are updated to the new look; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 9.1, 9.4; design subsection "Look check fixes (task 13)", item 4_

  - [x] 13.5 Add the Frenzy tint and the glowing Cracks
    - `games/spirit-board/draw-room.ts`: a dark red room tint with alpha `blend(0, FRENZY_TINT_MAX, drawnI)`, drawn over the room colour and under the Board; it uses only the Drawn_Intensity (no function of time), so it moves slowly and never pulses
    - `games/spirit-board/draw-board.ts`: the Cracks glow orange-red, drawn with the existing `crackGlowLevel`, with a dark line under the glow for shape
    - `games/spirit-board/theme.ts`: the tint and Crack glow colours, chosen so the tint's Relative_Luminance step between Drawn_Intensity 0 and 1 stays under 0.1; no new Counted_Effect kind
    - No new test; existing tests that the change breaks are updated to the new look; all flash-guard / flash tests keep passing (the existing flash-guard tests are updated to include the tint and glow colours if needed); no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 4.13, 12.1, 12.5; design subsection "Look check fixes (task 13)", item 5_

  - [x] 13.6 Hide the Planchette in Won and Lost
    - `games/spirit-board/screen-frame.ts`: the scene parts (and `SceneFrame.planchette`) for Won and Lost no longer include the Planchette, so `draw-planchette.ts` is not called in those phases; the Ghost_Name letters in the blanks stay visible; the Planchette comes back in a later Round's Playing phase
    - No new test; existing tests that the change breaks (for example the Planchette fade in Won and the dimmed Planchette in Lost) are updated to the new look; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: design subsection "Look check fixes (task 13)", item 6_

  - [x] 13.7 Let the Dust_Motes rise over the whole window height
    - `games/spirit-board/motion-paths.ts` (`dustMotes`): spread the motes over the full window height; each rises from the bottom edge and wraps to the bottom after it leaves the top edge, with a start phase spread over the whole cycle so the first frame already fills the window; speed, size, count and brightness stay as they are
    - `games/spirit-board/draw-room.ts`: draw the motes over the whole window height
    - No new test; existing tests that the change breaks are updated to the new look; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 7.3; design subsection "Look check fixes (task 13)", item 7_

  - [x] 13.8 Make the Lost and Won end looks stronger
    - `games/spirit-board/theme.ts`: `woodLost` `#140c08` → `#0d0b12` (colder and a little darker); `roomLost` stays `#030204` and stays the darkest room colour (14.3 and the task 24.2 check that it is darker than `room`; do not use a lighter colour); `lostLetter` `#382e28` → `#201e28`, about 1.2:1 against `woodLost` (14.4 allows above 1:1 to 1.5:1; no extra alpha in the draw code); new keys `lostShade` (`#04050a99`), `lostTextShadow` (`#000000cc`), `ghostEye` (`#0a0812e6`), `ghostGlow` (`#a8c0ff`), `ghostHalo` (`#8fa8ff`) and `wonTextGlow` (`#b8c8ff`)
    - `games/spirit-board/draw-board.ts` and `screen-frame.ts` (about lines 588 to 640, the Lost scene): in Lost fill `lostShade` over the Board wood, after the wood and before the letters; no Board_Light is drawn in Lost (the Candle is out, 10.7), and if the code draws one there, switch it off. Keep the keys that the existing tests read (`screen-frame.test.ts` about lines 287 to 292 and `screen.test.ts` about line 845 check room == `roomLost`, board == `woodLost`, letters == `lostLetter`), so they still pass
    - `games/spirit-board/draw-ends.ts`: "The candle died" gets `shadowColor = lostTextShadow` with `shadowBlur = LOST_TEXT_SHADOW_BLUR × k` and offset `LOST_TEXT_SHADOW_DY × k`; the Ghost_Figure eyes and mouth are filled with `ghostEye` and a soft edge (`GHOST_EYE_SOFT`), not cut out as holes; the sheet gets a soft blur (`GHOST_BLUR`), a cold glow (`ghostGlow`, `GHOST_GLOW_BLUR`) and a big cold halo (`ghostHalo`, a radial gradient reaching `GHOST_HALO_REACH` past the sheet, ending above the Ghost_Name row (a bounded box, no clip; the gradient reaches 0 at its edge) so it covers no text); the Won text gets a cold glow (`wonTextGlow`, `WON_TEXT_GLOW_BLUR`). The Ghost_Figure opacity cap `GHOST_OPACITY` (60 %) stays
    - `games/spirit-board/draw-candle.ts`: the Stub's Smoke_Wisps are blurred (`LOST_SMOKE_BLUR`) and curl sideways (`LOST_SMOKE_CURL`, `LOST_SMOKE_CURL_TURNS`) from the wisp's progress (or a time field of the frame; no clock read); the Wick_Ember glow breathes on the existing `EMBER_LOOP_MS` loop (`EMBER_GLOW_MIN`, `EMBER_GLOW_R_MAX`) and stays inside its 30 × 30 unit red box
    - `games/spirit-board/motion-paths.ts`: `ghostHaloLevel(sinceWon)`, a pure slow pulse on `GHOST_HALO_LOOP_MS` (4 s), faded in with the rise; `screen-frame.ts` puts it in the `SceneFrame`. It uses no new Counted_Effect kind (13.5 rule): the halo is part of the Ghost_Figure drawing
    - `games/spirit-board/motion.ts`: every new time, distance, opacity, scale and count of this task, as in the design block "Look fixes, tasks 13.8 to 13.12" (task 24.4); all new colours only in `theme.ts` (1.2, task 24.2)
    - Note: the Planchette is hidden in Won and Lost since 13.6, so Requirements 9.8 and 14.7 say "no Planchette", not "dimmed"; Requirement 13.2, task 11.9 and the design say "dark eyes", not "hollow eyes"
    - `games/spirit-board/flash-guard.test.ts`: add ONE example test: over every 1000 ms span of the Won Phase, the halo pulse (`ghostHaloLevel`, `GHOST_HALO_PEAK`, `ghostHalo` over `room`, `wood` and the dimmed letter colour) changes Relative_Luminance by less than `FLASH_MIN_CHANGE`, so it makes no Flash_Cycle (4.7)
    - Other existing tests that the change breaks are updated to the new look; Property 25 (the Ghost_Figure covers no text), the other `flash-guard.test.ts` cases and the Theme checks must still pass; if a Property fails, stop and ask, don't loosen the rule; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 4.7, 9.8, 10.8, 13.2, 13.3, 13.4, 14.3, 14.4, 14.6, 14.7; design subsection "Look check fixes (task 13)", item 8_

  - [x] 13.9 Redraw the Planchette (look only)
    - `games/spirit-board/draw-planchette.ts`: the body is a wood gradient (`planchetteWoodLight` to `planchetteWoodDark`) with a dark outline (`planchetteOutline`, `PLANCHETTE_OUTLINE_W`); the Glass_Window sits in a brass lens ring (`planchetteRing`, `PLANCHETTE_RING_W`) drawn outside the window radius; the engraved arrow is thin and dark (`planchetteArrow`, `PLANCHETTE_ENGRAVE_W`); the drop shadow uses `planchetteShadow`
    - `games/spirit-board/theme.ts`: the new keys `planchetteWoodLight` (`#c2924f`), `planchetteWoodDark` (`#6b4521`), `planchetteOutline` (`#2a1708`), `planchetteRing` (`#ffd98a`), `planchetteArrow` (`#1e1009`) and `planchetteShadow` (`#000000`), unless a current key already holds the same use; the sizes in `motion.ts`
    - These stay as they are: the size 132 × 168, the window radius 48 and its centre 54 below the body's top, `POINTER_RANGE` and the Pointer clamp in `rules.ts` (9.10), the window centre is the Pointer (9.2), the whole glyph lies inside the ring's inner edge (9.3), the shadow's offset plus blur is at most `PLANCHETTE_SHADOW` (15); the Board_Shake and Pointer_Tremble transforms stay
    - No new test; existing tests that the change breaks are updated to the new look; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 9.1, 9.2, 9.3, 9.4; design subsection "Look check fixes (task 13)", item 9_

  - [x] 13.10 Make the Board bigger at 16:9 by centring the whole group
    - `games/spirit-board/scene-layout.ts` (about lines 112 to 190): replace `HALF_GROUP_W` (850, used for both sides) with `LEFT_HALF_W = BOARD_W / 2 + REACH + HEART_W` (665) and `RIGHT_HALF_W = BOARD_W / 2 + REACH + COST_W + CANDLE_W + FLAME_ROOM` (850), each on its own line; centre the whole group (Heart, Board and Candle, 1515 units) across the window, not the Board's centre; the width limit is `availW / (LEFT_HALF_W + RIGHT_HALF_W)`; the two Planchette side limits are worked out per side from the Board centre's new place (92.5 units left of the window centre), as in the design part "scene-layout.ts (pure)", step 4; the Board stays 1000 : 600 and the layout stays independent of the Phase (5.10, 5.11); the Cost_Text stays left of the Candle and `COST_W` stays 160 (task 18.11 is unchanged); update the comments of `sceneLayout` and `HALF_GROUP_W`
    - New expected scales (from the code constants): about 0.8238 at 1280 × 720 (before 0.7341, +12 %) and about 1.2462 at 1920 × 1080 (before 1.1106, +12 %). Both stay width-limited. The other limits are at 1280 × 720: height 0.908, above the Board 1.022, below the Board 0.916, left 0.965, right 1.338; at 1920 × 1080: 1.398, 1.544, 1.365, 1.447, 2.006. The group then spans from 16 px to `width − 16` px at both sizes
    - `games/spirit-board/scene-layout.test.ts` (about lines 59 to 70): the two scale examples become `toBeCloseTo(0.82, 2)` at 1280 × 720 and `toBeCloseTo(1.25, 2)` at 1920 × 1080 (also in the case that checks the corner text and "leaves the scale unchanged"; fix both titles); the flame-right-edge example (about lines 73 to 77) still holds, because the window is width-limited and the group is centred (the flame box's right edge is `1920 − MARGIN`): add one more `expect` that the Heart's left edge is `MARGIN`; update any exact Board `x` or `y` value (the Board's top edge moves from y = 117.7 to 89.1 at 1280 × 720 and from 177.5 to 134.2 at 1920 × 1080, because the rows grow with the scale)
    - Property 11 (every part inside its margins, no overlaps, the grown and shaken Board) and Property 38 (the red area limit; its percentages in the design are for the old scale) must still pass; if a Property fails, stop and ask, don't loosen the rule. Check that the Lobby_Screen still fits at 1280 × 720 (6.11), because the Lobby_Candle grows with the scale
    - No new test; existing tests that the change breaks are updated; all flash-guard / flash tests keep passing; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 5.3, 5.4, 5.5, 5.10, 5.11; design subsection "Look check fixes (task 13)", item 10_

  - [x] 13.11 Show the jump scare from one image
    - The file `clients/public/scare/scare-face.jpg` (the Scare_Image, JPEG 1376 × 768, 205 KB) already exists; do not change or re-encode it. Add the line "Jump scare image made with an AI image tool" to the repository README
    - `games/spirit-board/constants.ts`: `SCARE_IMAGE_PATH = "/scare/scare-face.jpg"` (relative; Vite serves `clients/public/` at `/`, as for the fonts; no absolute web address, 1.8, 23.8)
    - `games/spirit-board/screen.ts`: when the Game_Screen starts, make one `Image` with `src = SCARE_IMAGE_PATH`, call `decode()`, keep it on success and `null` on failure; no other fetch. `drawScareCanvas` (about lines 176 to 184) draws the scare in every frame while it shows (`JUMP_SCARE_MS` 2000), passing `now − scareFrom` and the image (or `null`), instead of once
    - `games/spirit-board/draw-ends.ts` (`drawScare`, about lines 107 to 132): `drawScare(ctx, width, height, dpr, sinceMs, image)` reads no clock or state. It fills `scareBg` over the page, draws the image fitted (contain, 16:9 kept, black bars) and centred, with the lurch: scale `SCARE_SCALE_START` (0.85) to `SCARE_SCALE_PEAK` (1.08) in `SCARE_RISE_MS` (150 ms, ease-out), a slow creep to `SCARE_SCALE_END` (1.15), and a `SCARE_SHAKE_PX` (2.5 px) shake on `SCARE_SHAKE_LOOP_MS`; then a radial vignette squashed to the image's box (clear inside `SCARE_VIGNETTE_INNER`, opaque `scareBg` at the edge), so the image's frame edge does not show. With `null`, it draws a simple dark code face with the same lurch and vignette: a long head (`SCARE_HEAD_RATIO`) in `scareFace` fading radially into black, `scareHighlight` on the brow and nose, two dark sockets with an off-centre `scareEye` pinprick (`SCARE_PIN_R`), and a long dark mouth; update the `ScareCtx` type for `drawImage` and the other methods used
    - `games/spirit-board/theme.ts`: `scareFace` `#e9e9f2` → `#5e6458` (dark grey-green, no white); new keys `scareHighlight` (`#9aa092`) and `scareEye` (`#ffcc88`) for the fallback; `scareBg` and `scareDark` stay, so the `screen.test.ts` checks (about lines 864 to 865: a `scareBg` cover and a `scareFace` fill) still pass in a test with no image. `games/spirit-board/motion.ts`: `SCARE_SCALE_*`, `SCARE_RISE_MS`, `SCARE_SHAKE_PX`, `SCARE_SHAKE_LOOP_MS`, `SCARE_HEAD_RATIO`, `SCARE_PIN_R` and `SCARE_VIGNETTE_INNER` only there (task 24.4); no grain, crack, hair or mouth-line tables
    - The scare is still counted once, when it starts (flash-guard kind `"scare"`, the whole display, never skipped, 4.6); the redraw adds no kind. No new npm package (23.5), so no image-decoding test: the image's brightness (mean 0.013, 3.0 % of pixels above 0.1) is a Look_Check point (task 26.1)
    - `games/spirit-board/flash-guard.test.ts`: add ONE example test: over every frame of `JUMP_SCARE_MS` at 60 frames per second, `screenFlashFrame` commits exactly one counted start (general and red) at the first frame and none at the later frames, so the moving scare adds no Flash_Cycle beyond the one counted at its start (4.6, 4.7)
    - Create `games/spirit-board/draw-ends.test.ts` (it does not exist yet) with ONE example test with a fake context: with `null` the fallback face is drawn (a `scareFace` fill); with a fake loaded image `drawImage` is called with the contain-fit size, centred (14.1). No other new test
    - Other existing tests that the change breaks are updated; all other flash-guard / flash tests keep passing; if a Property fails, stop and ask, don't loosen the rule; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 4.6, 4.7, 14.1, 14.2, 23.5, 23.8; design subsection "Look check fixes (task 13)", item 11_

  - [x] 13.12 Make the Frenzy effects visible
    - `games/spirit-board/theme.ts`: `crackGlow` `#e4501a` → an amber (`#ffa733`), whose red share stays below the 0.8 Saturated_Red threshold at its capped opacity `CRACK_GLOW_FRENZY` (0.2), so Property 41 holds (the old colour was a Saturated_Red alone; at 0.3 it crossed 0.8); the Cracks use `crackGlow` and not `danger` (this fixes the mismatch between the design table and the Theme)
    - `games/spirit-board/draw-board.ts` (about lines 202 to 224) and `motion-paths.ts`: each Crack is the dark line, then a wide soft blurred glow (`CRACK_GLOW_BLUR`), then the existing thin bright line; the glow opacity is the existing `crackGlowLevel` times a new `crackGlowPulse(t)`, a slow loop (`CRACK_GLOW_PULSE_LOOP_MS` 1600 ms, at least 500 ms; `CRACK_GLOW_PULSE_MIN_SHARE`), so it never passes the cap
    - `games/spirit-board/draw-effects.ts`: reshape the Red_Edge_Pulse into a soft vignette (dark red at the window edge, fading to 0 at the band's inner edge, rounded corners, clear centre): a linear gradient in each side band and a radial gradient in each corner square, all inside the same four band boxes. Same effect, still driven by the Beat at 1 Hz, same colour `redEdge`, no new red part, peak still at most `RED_EDGE_PEAK_FRENZY`, so Requirement 8.13 and Properties 38 and 40 hold. A vignette that reaches past the band is a new decision: stop and ask
    - `games/spirit-board/draw-room.ts` (about lines 46 to 60) and `motion.ts`: `FOG_BANDS` 1 → 2; `drawFog` draws two soft drifting patches (the second one drifts by `−fogOffset`, so `Cycles` stays); each patch has opacity `fogOpacity(i) × FOG_PATCH_OPACITY_SHARE` (0.5), so where they overlap the combined opacity stays at or below the Fog opacity (0.1164 against 0.12 at Frenzy) and the readability check (7.5, task 24.2) still holds; add that bound as one more `expect` in the existing Fog case of `motion-paths.test.ts`; Requirement 7.2 and the design say "two soft patches"
    - These stay as they are: the Letter_Jitter (17 of 26, 12.3), the Board_Shake (12.1, linear, `BOARD_SHAKE_FRENZY`), and the Frenzy_Tint, which never pulses
    - `games/spirit-board/flash-guard.test.ts`: add ONE example test: the vignette as drawn (`redEdge` at up to `RED_EDGE_PEAK_FRENZY`, inside the four bands) changes Relative_Luminance by less than `FLASH_MIN_CHANGE` over every room under-colour, and `countsAsRedFlash(screenRedParts("red-edge"))` is false at 1280 × 720 and 1920 × 1080 (4.11, 4.13, 4.14)
    - Existing tests that the change breaks (for example `draw-effects.test.ts`) are updated to the new look; Properties 38, 39, 40 and 41 and the other `flash-guard.test.ts` cases must still pass; if a Property fails, stop and ask, don't loosen the rule; no game rule changes (`rules.ts` and the `board.ts` fields stay)
    - Leave the repo compiling with `tsc --noEmit` and `vitest --run` green
    - _Requirements: 4.11, 4.13, 4.14, 7.2, 7.5, 12.5; design subsection "Look check fixes (task 13)", item 12_

- [x] 14. Messages, Round_Host and Phantom names
  - [x] 14.1 Add the Wrong_Notice and the Intensity_Notice to the payloads
    - `games/spirit-board/wire.ts`: `{ k: "wrong" }`, `{ k: "intensity"; i }` and optional `i` in `roles`; `wrongMsg`, `intensityMsg` and the `intensity` argument of `rolesMsg`; `parseHostMsg` accepts exactly the key sets of the design section "wire.ts (pure)" (`i` a whole number 0 to 20, only with `"guide"` in `r`)
    - `wire.test.ts` examples: each new message parses (20.8); `i` of 0.5, −1 or 21, `i` without the Guide, and an extra field give null (20.11, 20.14); old cases still pass
    - _Requirements: 20.8, 20.11, 20.14_

  - [ ]* 14.2 Add property test for the payloads
    - Add `hostMsgArb` with one-change mutations (including the new kinds and `i`) to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/wire.test.ts`
    - **Property 32: Host payloads round-trip and the parser is exact**
    - **Validates: Requirements 20.8, 20.11, 20.14**

  - [x] 14.3 Add the Phantom_Namer and use it in the Round_Host
    - `games/spirit-board/phantom-names.ts`: `PHANTOM_NAME_LIST` (the 16 names of "Values chosen in design") and `phantomNamer(list, count, randoms)` in place of `phantomNames`, as in the design section "phantom-names.ts (pure)"
    - `round-host.ts`: `start()` names the Phantoms with `phantomNamer(link.players, need, [random(), …])`
    - Replace the "Phantom N" cases in `phantom-names.test.ts` and `round-host.test.ts`; new titles name 16.2, 16.3 and 16.4: Phantoms join with list names (16.2); "Phantom N" names follow once the list runs out (16.4); every list name passes `checkName` unchanged, no two are equal case-insensitively, and none is a Name_List entry, a Role name, "Phantom" or of the form "Phantom N" (16.1; the trademark part of 16.1 is checked in task 24.5)
    - Update any test in `tests/` that expects "Phantom N" names, so that `vitest --run` passes
    - _Requirements: 16.1, 16.2, 16.3, 16.4, 16.8, 16.9_

  - [ ]* 14.4 Add property test for valid Phantom names
    - Add `acceptedNameArb` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/phantom-names.test.ts`
    - **Property 27: Phantom_Namer gives valid, distinct names**
    - **Validates: Requirements 16.4, 16.5**

  - [ ]* 14.5 Add property test for the Phantom_Namer model
    - Test in `games/spirit-board/phantom-names.test.ts` against the reference model
    - **Property 28: Phantom_Namer matches its model**
    - **Validates: Requirements 16.3, 16.7**

  - [ ]* 14.6 Add property test for every list name
    - Test in `games/spirit-board/phantom-names.test.ts`
    - **Property 29: Every listed name can be picked**
    - **Validates: Requirements 16.6**

  - [x] 14.7 Send the Wrong_Notice
    - `round-host.ts`: in `route`, a merged report with `wrongLock !== null` and `ended === null` broadcasts `wrongMsg()` once
    - `round-host.test.ts` examples: one Wrong_Notice per wrong Lock (20.5); none for a report with no wrong Lock or one that ends the Round, including a tick whose sub-steps make a wrong Lock and then Lost (20.5, 20.15); none in Lobby, Won or Lost (20.15); the message holds only `k` (20.8)
    - _Requirements: 20.5, 20.8, 20.15_

  - [x] 14.8 Send the Intensity_Notice
    - `round-host.ts`: `NoticeState` and `noticeStep`; in the deal, `intensityMsg(toTwentieths(intensityOf(state)))` right after the Guide holder's Roles message; at the end of every Playing tick, `noticeStep` sends to `holders.guide` only; the Guide's State_Request reply carries `i`, as in the design
    - `round-host.test.ts` examples: the deal sends Roles, then `{ k: "intensity", i: 0 }`, to the Guide only (20.7, 20.8); a change inside 500 ms is sent by the first tick after the gap with that tick's value (20.7); the Guide's State_Request reply has `i` and other replies have none (20.14); no notice in Lobby, Won or Lost (20.15)
    - _Requirements: 20.7, 20.8, 20.14, 20.15_

  - [ ]* 14.9 Add property test for notice spacing
    - Add `noticeSeqArb` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/round-host.test.ts`
    - **Property 33: Intensity_Notices are spaced and carry the latest value**
    - **Validates: Requirements 20.7**

  - [x] 14.10 Handle the notices in the phone reducer
    - `games/spirit-board/phone-view.ts`: `PhoneStep` gets `sting`, `whisper` and `intensity`; `newFakeClue(shown, received)`; the table rows of the design section "Phone: …" for `wrong`, `intensity`, `roles` with `i` and Clue_Sets; `phone.ts` and `phone-view.test.ts` follow the new `PhoneStep` shape (`phone.ts` ignores the new flags until group 22)
    - `phone-view.test.ts` examples: a broadcast `wrong` sets `sting` in a Role_View and the Watcher_View only (20.6, 20.11); a private `intensity` reports `i / 20` in any view and changes no view (20.4, 20.11); the first Clue_Set with a Fake_Clue sets `whisper`, the same set again does not (20.3)
    - _Requirements: 20.3, 20.4, 20.6, 20.11_

  - [ ]* 14.11 Add property test for the phone notices
    - Test in `games/spirit-board/phone-view.test.ts`, with an event pool of `joined`, `wrong`, `intensity`, `roles` with and without `i`, broken payloads and the older kinds
    - **Property 34: The phone answers the notices only where it should**
    - **Validates: Requirements 20.4, 20.6, 20.11**

  - [ ]* 14.12 Add property test for the Whisper decision
    - Test in `games/spirit-board/phone-view.test.ts`
    - **Property 35: A Whisper plays only for a new Fake_Clue**
    - **Validates: Requirements 20.3**

  - [ ]* 14.13 Add property test for Phantom_Bots and the notices
    - Test in `games/spirit-board/phantom-bot.test.ts`; `phantom-bot.ts` needs no change
    - **Property 36: Phantom_Bots ignore the new notices**
    - **Validates: Requirements 20.12**

  - [x] 14.14 Keep the Pointer inside the Pointer_Range
    - `games/spirit-board/board.ts`: export `POINTER_RANGE` = the smallest rectangle that holds every field, computed from `FIELDS` (x 40 to 960, y 70 to 560)
    - `games/spirit-board/rules.ts`: clamp the Pointer to `POINTER_RANGE` in place of 0 to `BOARD_W` and 0 to `BOARD_H`
    - `games/spirit-board/scene-layout.ts`: work out `PLANCHETTE_ABOVE`, `PLANCHETTE_BELOW` and `PLANCHETTE_SIDE` as the reach past the Board edge from `POINTER_RANGE` (never below 0), and fix their comments; the Board may grow when the reach shrinks
    - Update the tests that assume the Board bounds (rules Property for Requirement 4.4, `flash-guard.test.ts` pointer arbitrary, `scene-layout.test.ts` scale values); add one example in `scene-layout.test.ts`: the Board grown by the three Planchette reaches per side lies inside the window less the Red_Edge band at 1280 × 720 and 1920 × 1080
    - Update spirit-board `requirements.md` 4.4 and 4.7 text to say "the Pointer_Range (spirit-board-look Requirement 9.10)"
    - Design: "Pointer_Range (fix after the Look_Check)"
    - _Requirements: 5.5, 9.9, 9.10, 23.4_

- [ ] 15. Checkpoint - messages, Round_Host and Phantom names
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 16. Kit outputs
  - [x] 16.1 Add wave types, glide, filter and a loudness level to play
    - `kit/outputs/sounds.ts`: `Wave` with `"sawtooth"`, `"square"` and `"noise"`, optional `endHz` and `filterHz`, `LoopLayer` and `LoopSpec`; `kit/outputs/audio.ts`: `play(spec, level = 1)` multiplies `peak` by the clamped level; one 1-second noise buffer per context from a small fixed generator; `createBiquadFilter` in `AudioContextLike`, as in the design section "kit/outputs additions"
    - `kit/outputs/audio.test.ts` with the fake context: level 0.5 halves the peak; level 2 and −1 clamp; a noise spec uses the buffer and a filter; an `endHz` glides the pitch; old cases pass unchanged
    - _Requirements: 19.8, 20.10_

  - [x] 16.2 Add the sound loop
    - `kit/outputs/audio.ts`: `SoundLoop` and `loop(spec)`: layers into one gain node at level 0, `setLevel` with `setTargetAtTime(level, now, rampMs / 3000)`, `stop` ramps to 0 and then stops and disconnects every node
    - `audio.test.ts`: the loop builds one source per layer, starts at level 0, ramps with `setTargetAtTime`, and `stop` disconnects every node (19.8)
    - _Requirements: 19.3, 19.8, 20.4_

  - [x] 16.3 Let the game choose the Tap_Sound and the Signal_Sound
    - `kit/outputs/tap-feedback.ts`: `controllerTap(withSound, sound = TAP_SOUND)`; `kit/inputs/tap-input.ts`: optional `sound` in `TapInputDeps`, passed to `controllerTap`; `kit/outputs/signal-output.ts`: `signal(sound = SIGNAL_SOUND)`
    - Tests in `tap-feedback.test.ts`, `kit/inputs/tap-input.test.ts` and `signal-output.test.ts`: a chosen sound is played (20.1, 20.2); with none, `TAP_SOUND` and `SIGNAL_SOUND` play as before
    - _Requirements: 20.1, 20.2_

  - [x] 16.4 Make the kit Flash and Away overlay colours settable
    - `kit/outputs/flash.ts`: background `var(--signal-flash-bg, #c8ffd8)`; `clients/phone/away-overlay.ts`: background `var(--away-bg, rgba(0,0,0,0.85))` and text `var(--away-fg, #fff)`
    - Tests in `kit/outputs/flash.test.ts` and `clients/phone/away-overlay.test.ts`: the inline style uses the variable with today's colour as fallback, so the kit demo looks the same (1.11)
    - _Requirements: 1.1, 1.11, 23.6_

- [ ] 17. Checkpoint - kit outputs
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 18. Game_Screen Lobby, Round DOM and Ambience
  - [x] 18.1 Add the Ambience and the heart sound level
    - `games/spirit-board/screen-sounds.ts`: `AMBIENCE` as a `LoopSpec` (two detuned sine drones at 55 and 82.4 Hz with a slow wobble, a quiet low-passed noise layer); `screen.ts`: the Start handler runs `audio.unlock()` first, then, while no Ambience exists and the unlock did not throw, `audio.loop(AMBIENCE)` in a `try` at level 0; each frame calls `setLevel(levels.ambience, SOUND_RAMP_MS)` when it changed by 0.005 or more; the heart sound plays with `audio.play(HEART_SOUND, levels.heart)`
    - `screen.test.ts`: one Ambience after the first Start, none more after later Starts or Play again (19.1, 19.2); no Web Audio or a throwing unlock gives no Ambience and Start still deals (19.6, 14.2); a throwing `loop` still lets the heart, "wrong" and scare sounds play (19.7); the level ramps to 0 during the scare and back after it (19.9)
    - _Requirements: 12.8, 14.2, 19.1, 19.2, 19.3, 19.4, 19.6, 19.7, 19.9_

  - [x] 18.2 Hand the game the Screen_Shell info
    - `clients/screen/shell.ts`: `ShellInfo`, and `info()`, `onInfo(fn)`, `drawQr(canvas, text)` (today's QR drawing from `room-view.ts`: dark modules on white, quiet zone of 4) and `retry()` on `ScreenShell`, as in the design section "Screen_Shell: clients/screen/shell.ts"; `render()` stores the info and calls the listeners; the kit demo keeps appending the shell elements
    - Tests in a new `clients/screen/shell.test.ts` or in `room-view.test.ts`: `info()` holds the code, URL and warnings after a Room_Code, and `room: null` before it and after "server full" (6.13); `onInfo` fires on a change; the kit demo page is unchanged (23.6)
    - _Requirements: 6.3, 6.13, 23.6_

  - [x] 18.3 Add the Lobby_Screen DOM builder
    - Create `games/spirit-board/lobby-view.ts`: built once, updated from `DomFrame.lobby` only when the data changed: the three-column grid; title, task text, the turned QR_Card with "Scan to join", a canvas filled by `drawQr` and "Room code" with the code (no canvas and no code without a Room_Code), the wrapped join URL, warnings, status line with "Try again"; Seat_Rows with Seat_Candle (`lit`, `dim`, `out`), Slot number, name or "Empty seat", Phantom_Mark and "reconnecting" or "away"; the empty Reserved_Row; the Seat_Mode Option_Row as `button`s with `aria-pressed` (hidden with `visibility: hidden`); Start; "server full" and the Phantom join failure message; the empty Lobby_Candle column
    - `games/spirit-board/lobby-view.test.ts` with the fake `Document`: QR_Card parts and `drawQr` called with the URL (6.2, 6.3); no QR canvas or code without a Room_Code (6.13); the join URL in full (6.4); Option_Row buttons with `aria-pressed`, Enter and Space as native buttons, one selected (6.8); the Reserved_Row is empty (6.12); a hidden Option_Row keeps its space (6.17); every part of 6.1 is present (6.1)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.12, 6.13, 6.14, 6.15, 6.16, 6.17_

  - [x] 18.4 Show the Lobby_Screen
    - `screen.ts`: `ScreenParts.lobby` becomes `shell: Pick<ScreenShell, "info" | "onInfo" | "drawQr" | "retry">`; the Lobby uses `lobby-view.ts` with `seatRows(players, host.phantoms())`; the radios are removed; `onInfo` only marks the frame dirty; `clients/screen/spirit-board.ts` passes the shell parts and no longer appends the shell elements
    - `screen.test.ts`: the radio cases become Option_Row button cases, titled with 6.8; a kicked Phantom leaves the Seat_Rows from the next frame (15.8); the Phantom_Mark shows only for live Phantoms (6.16); the Lobby_Screen shows nothing of the Round_Screen (15.1)
    - _Requirements: 6.1, 6.8, 6.16, 15.1, 15.8, 22.2, 23.6_

  - [x] 18.5 Add the Round_Screen DOM
    - Create `games/spirit-board/round-view.ts` and use it in `screen.ts`: the Corner_Title, the Corner_Room, the one-line Round_Status_Line (warnings and status joined with " · ", ellipsis, full `textContent`) and "Play again", each placed from `SceneLayout` only when the layout changes; "Play again" hides itself and disarms inside its click handler and ignores presses until a later Round's end shows it again; the old Play again button is removed
    - `games/spirit-board/round-view.test.ts` with the fake `Document`: the corners show "Spirit Board" and "Room " plus the code (5.2); the status line holds the full text and hides when empty (5.8); "Play again" is a styled button and works by click and keyboard (13.6); a second press does nothing (15.7); "Play again" shows in the same frame as the first Lost-look frame (14.8)
    - _Requirements: 5.2, 5.8, 13.6, 14.8, 15.7_

  - [x] 18.6 Style the Lobby_Screen
    - `look.ts`: add the Lobby rules to `SCREEN_CSS` (the `[hidden]` rule stays first, only `var(--…)` for colours, fonts, times and angles) for every class `lobby-view.ts` uses, as in the design part "Lobby style in SCREEN_CSS": the three-column grid, the title glow, the light turned QR_Card, Seat_Rows with no bullets and a gap between Seat_Candle, Slot number and name, the CSS-drawn Seat_Candle (`lit`, `dim`, `out`), the Option_Row as a row of buttons with the selected one brighter, the Reserved_Row at `--option-row-h`, Start with and without glow; every part fits inside 1280 × 720 (6.11)
    - `look.test.ts`: one example test "SCREEN_CSS has a rule for every class lobby-view.ts uses" (6.1, 6.5, 6.12)
    - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 6.9, 6.10, 6.11, 6.12, 6.14, 6.15, 6.16, 6.17_

  - [x] 18.7 Polish the Lobby_Screen
    - `look.ts`: change the Lobby rules in `SCREEN_CSS` as in the design part "Lobby polish (task 18.7)": columns centred top to bottom with a wider gap and side padding; `.lobby-middle` as a wood panel (`--c-wood`, `--c-brass` border, radius, `--c-wood-edge` outer and inner shadow, padding, centred, maximum width); larger Seat_Rows with the Seat_Candle centred and no border on the last row; Start centred with a minimum width; `.title` sized with `clamp` and on one line; only `var(--…)` for colours; every part fits inside 1280 × 720 (6.11)
    - No new test; the existing `look.test.ts` cases must still pass
    - _Requirements: 6.1, 6.11, 6.15_

  - [x] 18.8 Size the Round_Screen rows from the layout scale
    - `scene-layout.ts`: the two-pass layout of the design part "Round_Screen text sizes (task 18.8)": first pass with today's minimum rows gives `k0`; the corner font, the "Play again" box and font and the status font come from `k0` (new constants `CORNER_FONT_UNITS = 32`, `CORNER_FONT_MIN_PX = 22`, `TEXT_LINE_H = 1.3`, `PLAY_AGAIN_H_UNITS = 80`, `PLAY_AGAIN_W_UNITS = 360`, `PLAY_AGAIN_FONT_UNITS = 30`, `PLAY_AGAIN_FONT_MIN_PX = 18`, `STATUS_FONT_UNITS = 18`, `STATUS_FONT_MIN_PX = 12`, each on its own line); second pass with those rows gives `scale`; the `status` box is as high as "Play again"; `SceneLayout` gets `text: { corner, status, playAgain }`; fix any hand-made `SceneLayout` in tests for `tsc`
    - `scene-layout.test.ts`: one example: at 1280 × 720 `text.corner` ≥ 22 and at 1920 × 1080 it is larger; the scale at both sizes is unchanged (5.2, 13.6); Property 11 and the other cases must still pass (update an exact Board `y` value if it moved)
    - _Requirements: 5.2, 5.4, 5.5, 5.8, 13.6_

  - [x] 18.9 Show the corner texts and "Play again" bigger
    - `round-view.ts`: when the layout changes, set `style.fontSize` from `layout.text.corner` on the Corner_Title and the Corner_Room (`line-height` = box height, `white-space: nowrap`) and from `layout.text.playAgain` on "Play again", as in the design section "Round_Screen DOM: round-view.ts"
    - `look.ts`: a `.play-again` rule in `SCREEN_CSS` in the look of 13.6 (`--c-control-fill`, thin `--c-gold` border, `--c-gold` text in `--f-caps`, letter-spaced capitals, centred); only `var(--…)` for colours and fonts
    - `round-view.test.ts`: one example: the corner and "Play again" font sizes equal `layout.text` (5.2, 13.6)
    - _Requirements: 5.2, 13.6_

  - [x] 18.10 Show the Round_Status_Line only while Playing, in full
    - `screen-frame.ts`: `round.status` is `""` unless the Phase is Playing, so the line hides in Won and Lost
    - `round-view.ts`: the line wraps (no `nowrap`, no `text-overflow: ellipsis`), sits at the bottom of its box, uses `layout.text.status`, and steps its font size down by 1 px while `scrollHeight > clientHeight` (at most `STATUS_FIT_STEPS = 8`, not below `STATUS_FONT_MIN_PX`), as in the design section "Round_Screen DOM: round-view.ts"
    - `round-view.test.ts`: the case "5.8: … one ellipsis line …" becomes "5.8: the status line holds the full text, wraps with no ellipsis and hides when empty"; `screen-frame.test.ts`: one example: with a warning, `round.status` is not empty while Playing and is `""` in Won and in Lost (5.8)
    - _Requirements: 5.8_

  - [x] 18.11 Make the Cost_Text bigger with a steady glow
    - `draw-candle.ts`: `COST_FONT_UNITS` 32 → 60, new `COST_GLOW_UNITS = 10`; `shadowColor` danger and `shadowBlur = COST_GLOW_UNITS × k` with no function of time; right-align at `box.x + box.w − COST_GLOW_UNITS × k` and fit to `box.w − 2 × COST_GLOW_UNITS × k`, as in the design part "Bigger Cost_Text (task 18.11)"
    - `scene-layout.ts`: `COST_TEXT_H` 50 → 80; `COST_W` stays 160
    - No new test; Property 38 (the red area limit), the other `flash-guard.test.ts` cases, Property 11 and the Cost_Text place cases in `screen-frame.test.ts` must still pass; if Property 38 fails, stop and ask
    - _Requirements: 4.11, 5.3, 5.4, 10.9_

  - [x] 18.12 Mute the Lobby warnings
    - `look.ts`: in `SCREEN_CSS`, `.warning`, `.server-full` and `.join-failed` use `--c-muted` and `font-size: 0.85rem`, never `--c-danger`; every part still fits inside 1280 × 720 (6.11)
    - `look.test.ts`: one example: the rule for `.warning, .server-full, .join-failed` uses `--c-muted` and no `--c-danger` (6.18)
    - _Requirements: 6.11, 6.18_

- [ ] 19. Checkpoint - Game_Screen
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can open `/spirit-board/` locally to see the new Game_Screen before the next group.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 20. Game_Phone views and Role parts
  - [x] 20.1 Add the Game_Phone page style
    - `look.ts`: `PHONE_CSS` (the `[hidden]` rule first, only `var(--…)` values) for every view of 17.1: page background with the faint warm glow, gold small-capital headings, cream body text of at least 16 px, controls in every state, the Away overlay and Upright_Note hooks; the existing classes (`role-block`, `clue-list`, `fake-tell`, `clue-blink`, `heart-button`, `heart-pulse`) move to variables; remove `PAGE_CSS`
    - `phone.ts`: export `installPhoneLook(doc)` (variables on `<html>`, one `<style>` with `PHONE_CSS`, `loadThemeFonts`); `render` no longer adds a `<style>`; `clients/phone/spirit-board.ts` calls `installPhoneLook(document)` before `startPhoneShell`
    - `look.test.ts`: the case "has the Fake_Tell flicker class and the heart pulse class" now checks the classes use `--m-heart-peak`, `--m-pulse-ms` and the Fake_Tell variables (18.14, 18.7); every `var(--…)` in `PHONE_CSS` has an entry in `themeVars()`; `phone.test.ts`: the style is installed once before the first view (17.2); which view shows for each view of 17.1 (17.1)
    - _Requirements: 1.1, 1.4, 1.5, 17.1, 17.2, 17.3, 17.12, 17.13, 17.14, 17.15_

  - [x] 20.2 Add the Phone_Shell parts and options
    - `clients/phone/shell.ts`: `PhoneShellParts` gets `audio`, `onFlash(fn)` (true when the Flash layer shows, false when it hides) and `signal(sound?)`; `startPhoneShell` gets the options `grantDots` and `joinHeader`, as in the design section "Phone_Shell: clients/phone/shell.ts"; `phone.ts` `PhoneParts` follows the new shape
    - New `clients/phone/shell.test.ts` with the fake `Document`: without the options the four grant lines show as today (17.9); with `grantDots` the view is placed after every section and gets four `set` calls after the Start_Tap and none before (17.5, 17.10); `set("wakeLock", …)` and `set("sound", …)` follow later changes (17.7); the join header comes before the join form (17.4); `onFlash` hears true and false around the Flash
    - _Requirements: 17.4, 17.5, 17.7, 17.9, 17.10, 23.6_

  - [x] 20.3 Add the Grant_Dots
    - Create `games/spirit-board/grant-dots.ts` with `GrantLabel`, `grantDotLook`, `grantDotName`, `GrantDotsView` and `createGrantDots(doc)`; `phone.ts` re-exports `createGrantDots`; `clients/phone/spirit-board.ts` passes it as `grantDots`
    - `games/spirit-board/grant-dots.test.ts`: three looks differ in shape or fill (17.6); all 12 accessible names, such as "Wake lock: denied", with the label as visible text (17.11); `set` changes only one dot (17.7)
    - Change the grant text line cases of the Game_Phone to Grant_Dot cases, titled with 17.5 and 17.9; the kit demo cases keep the lines
    - _Requirements: 17.5, 17.6, 17.7, 17.11_

  - [x] 20.4 Add the join header
    - Create `games/spirit-board/phone-parts.ts` with `buildJoinHeader(doc)` (a CSS candle with flame layers moved by the `--m-flame-*` variables and its Glow, then `h1` "Spirit Board"); `phone.ts` re-exports it; `clients/phone/spirit-board.ts` passes it as `joinHeader`; join form CSS in `PHONE_CSS` (labels in small capitals, centred letter-spaced code, wide "Join" button, error lines in `danger`, wrapping)
    - `phone.test.ts` or a new `phone-parts.test.ts`: the header holds the candle and the title, set with `textContent` (17.4)
    - _Requirements: 17.4_

  - [x] 20.5 Add the Role_Headers
    - `phone-parts.ts`: `roleHeader(role)` (`p.role-label` "Your role", `h2.role-name`, `div.role-divider`, `p.role-instruction`); `phone.ts`: one `section.role` per held Role in `ROLES` order, header followed directly by the Role part
    - `phone.test.ts`: the role-block markup cases become Role_Header cases, titled with 18.1; a Guide and Seer phone shows two headers in order and nothing of the other Roles (18.1)
    - _Requirements: 18.1_

  - [x] 20.6 Add the Guide_Dial place function
    - Create `games/spirit-board/guide-dial.ts` with `dialPlace(tilt, dial)` as in the design; add it to `PURE_FILES`
    - `games/spirit-board/guide-dial.test.ts` examples: `null` and `[0, 0]` give the centre; a tilt of 4° lies on the inner circle and 30° or more on the rim; `x > 0` goes right and `y > 0` goes down (18.2)
    - _Requirements: 18.2, 18.3_

  - [ ]* 20.7 Add property test for the Guide_Dial place
    - Add `tiltArb` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/guide-dial.test.ts`
    - **Property 30: The Guide_Dial shows the tilt**
    - **Validates: Requirements 18.2, 18.3**

  - [x] 20.8 Show the Guide_Dial
    - `phone-parts.ts`: `guideDial` (canvas with wooden dial, brass rim, crosshair, inner circle and small Planchette, and `draw(place)`); `phone.ts`: mount the Tilt_Input with `setInput: (v) => { latestTilt = v; link.setInput(v); }`; a phone frame loop redraws the dial at most once per animation frame and only when `latestTilt` changed; the Drag_Pad gets the Theme look by its class
    - `phone.test.ts` with a fake frame scheduler: two tilts before a frame give one drawing at the latest place (22.8); no drawing in the input handler (22.8); the dial sends nothing (18.5, 22.7); the Drag_Pad shows with the dial (18.4)
    - _Requirements: 18.2, 18.4, 18.5, 22.7, 22.8_

  - [ ]* 20.9 Add property test for the unchanged tilt
    - Test in `games/spirit-board/phone.test.ts`, with Tilt_Value sequences from `tiltArb` passed through a fake Tilt_Input
    - **Property 31: The Guide's tilt passes through unchanged**
    - **Validates: Requirements 18.5, 22.7**

  - [x] 20.10 Show the Clue_Cards and the new Clue_Blink
    - `phone-parts.ts`: `clueCards`; `phone.ts`: the Letter_Line as a caps heading, then `ul.clue-list` of `li.clue-card` cards turned by `±var(--m-clue-turn)`, first anticlockwise then alternating, `data-fake` on a Fake_Clue card, full text wrapping; the Clue_Blink is the `clue-blink` class on the list (`filter: brightness(var(--m-clue-blink-brightness))` with the fade variable), removed after `CLUE_BLINK_MS`; a blink while one shows only re-arms the timer, with no new dip
    - `phone.test.ts`: cards in Clue_Set order with alternating turns (18.6); a 40-character Clue is shown in full (18.6); the blink class is on the list only, never on the Letter_Line (18.9); a second blink re-arms the timer and does not remove and re-add the class (4.9)
    - _Requirements: 4.9, 18.6, 18.9_

  - [x] 20.11 Add the Fake_Tell flick plan
    - Create `games/spirit-board/phone-fx.ts` with `flickDue(shownAt, lastDue, now)` as in the design; add it to `PURE_FILES`
    - `games/spirit-board/phone-fx.test.ts` examples: flicks are due 1300 ms apart (two every 2.6 s) (18.7); several overdue flicks give one due time (4.9); nothing is due before the first 1300 ms
    - _Requirements: 4.9, 18.7_

  - [x] 20.12 Show the Fake_Tell flicks
    - `phone.ts`: keep the shown-at time of the shown Fake_Clue text (reset when a new Fake_Clue text shows); the phone frame loop passes each `flickDue` result to `flickGate` and toggles `.flick` on the `data-fake` card for `FAKE_TELL_FLICK_MS` when it starts; `PHONE_CSS`: `.flick` turns the card `violet` and keeps the text colour, size and place
    - `phone.test.ts` with fake time: flicks start only on Fake_Clue cards and never on a Real_Clue card, also during a Clue_Blink (18.7, 18.8); flicks after a long gap are at least 1000 ms apart (4.9)
    - _Requirements: 4.9, 18.7, 18.8_

  - [x] 20.13 Show the Spirit_Glass
    - `phone-parts.ts`: `spiritGlass`; `phone.ts`: the unlit `div.spirit-glass` in the Medium's part, lit by `parts.onFlash(lit => …)` exactly while the Flash shows; the Shake_Button keeps its kit element with the Theme look
    - `phone.test.ts`: the glass is unlit with no Flash (18.10); it lights with the Flash and goes dark when the Flash ends (18.11); a shake or a Shake_Button press leaves it unchanged (18.16); the Shake_Button shows with the glass (18.12)
    - _Requirements: 18.10, 18.11, 18.12, 18.16_

  - [x] 20.14 Show the Heart_Button pulse
    - `phone-parts.ts`: `styleHeartButton` (class `heart-button`, `aria-label="Heartbeat"`); `phone.ts`: a Beat_Cue adds `pulse` and `pulse-glow` in the handler; a timer of `HEART_BUTTON_SHOWN_MS` removes both; a Beat_Cue while they are on only re-arms the timer; `HEART_PULSE_MS` and `HEART_PULSE_CLASS` go away
    - `phone.test.ts`: the heart-pulse timer cases now check the `pulse` and `pulse-glow` classes and their 500 ms timer, titled with 18.14; Beat_Cues at 0, 520 and 900 ms give pulse starts at 0 and 520 only (4.12, 4.9); a Beat_Cue starts no sound, vibration, Tap_Haptic or Flash (18.14); the Keeper's tap still sends the Tap_Event (18.13, 21.1)
    - _Requirements: 4.9, 4.12, 18.13, 18.14, 21.1_

  - [x] 20.15 Add property test for the Game_Phone flash limit
    - Add `phoneRunArb` (one dealt Role combination, page 360 × 640 or 430 × 932, messages as in the design section "Generators") to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/flash-guard.test.ts`, driving `mountSpiritBoardPhone` with the fake `Document`, timers and frame scheduler of `phone.test.ts` and counting each handler call's starts with `phoneFootprint`, `phoneRedParts`, `countsAsFlash` and `countsAsRedFlash`
    - **Property 8: A Game_Phone never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms**
    - **Validates: Requirements 4.2, 4.9, 4.12, 4.13, 18.7, 18.8**

  - [x] 20.16 Polish the join form, the error colour and the safe area
    - `theme.ts`: new colour `dangerText: "#f06a5a"`; `danger` stays as it is
    - `look.ts` (`PHONE_CSS`), as in item 1 of the design part "Phone shell polish (tasks 20.16 to 20.20)": `#app` padding with `env(safe-area-inset-*)`; no `background-attachment: fixed`; warm radial light on `.join-header` only; centred `2rem` title with a gold glow; labels `0.85rem` muted small capitals; one 2 px focus outline (`outline-offset: -1px`); `.join-message p` uses `--c-danger-text`; only `var(--…)` for colours
    - `colour.test.ts`: one example: `dangerText` on `phoneBg` has a contrast of at least 4.5:1 (17.13); `look.test.ts`: `.join-message p` uses `--c-danger-text`, not `--c-danger` (17.4)
    - _Requirements: 17.3, 17.4, 17.12, 17.13, 17.18_

  - [x] 20.17 Make "Touch to start" a full-screen view
    - `clients/phone/shell.ts`: only when `joinHeader` is given, put one more `joinHeader(doc)` before the start button, give the start section the class `start-view`, and let a click anywhere on that section (outside the button) call the same start function as the button, which still runs `startTap` before any `await`; the `started` flag keeps it to one Start_Tap; without `joinHeader` nothing changes (kit demo)
    - `look.ts` (`PHONE_CSS`): `.start-view` full height, centred both ways, big button, as in item 2 of the design part "Phone shell polish"
    - `clients/phone/shell.test.ts`: with `joinHeader` the start section has the class `start-view` and the header before the button, and a click on the section starts one Start_Tap, a second click none (17.17); without the option the start view is as today (17.9, 23.6)
    - _Requirements: 17.2, 17.17, 23.6_

  - [x] 20.18 Hide the granted Grant_Dots
    - `grant-dots.ts`: `set` hides the row of a "granted" Grant and shows it otherwise; the element gets the class `all-granted` while all four rows are hidden; `look.ts`: `.grant-dots.all-granted { display: none; }` (item 3 of the design part "Phone shell polish")
    - `grant-dots.test.ts`: a granted row is hidden and a denied or not supported row shows; all four granted gives `all-granted`; a later change back shows the row again; accessible names are unchanged (17.5, 17.7)
    - _Requirements: 17.5, 17.7, 17.15_

  - [x] 20.19 Add the seat view part with lit, out and cold candles
    - `phone-parts.ts`: `buildCandle(doc, look)` (`"lit" | "out" | "cold"`, the `out` look with a `div.join-smoke`), used by `buildJoinHeader` with `"lit"`; `buildSeatView(doc, { look, name, slot, message, messageClass })` with the candle, the name and "Seat N", the hint "Look at the screen" (`LOOK_HINT_TEXT`) and the message, all with `textContent` (item 4 of the design part "Phone shell polish")
    - `motion.ts`: `PHONE_SMOKE_RISE_PX = 40`, `PHONE_SMOKE_OPACITY = 0.3`; `look.ts`: `themeVars()` gets `--m-phone-smoke-rise`, `--m-phone-smoke-opacity` and `--m-lost-smoke-life`; `PHONE_CSS` gets `.seat-view`, its texts, `.join-candle.out`, `.join-smoke` (from/to keyframes only) and the steady `.join-candle.cold` glow in `--c-ghost`
    - `phone-parts.test.ts`: the seat view holds the candle, the name with the seat, the hint and the message; `out` has no flame part and one smoke part; `cold` has the class `cold` (17.16); the join header still holds the candle and the title (17.4)
    - _Requirements: 17.4, 17.8, 17.16_

  - [x] 20.20 Show the seat view in the Waiting_View and the End_View
    - `phone.ts` `render`: `waiting` shows `buildSeatView` with `"lit"`, `WAITING_TEXT` and the class `waiting-view`; `end` shows `"out"` for "lost" and `"cold"` for "won", `endText(v.res, v.name)` and the class `end-view`; the name and Slot come from `link.player` (item 5 of the design part "Phone shell polish"); no new message type
    - `phone.test.ts`: one example: the Waiting_View shows the player's name and the hint; the lost End_View has the `out` candle and the won End_View the `cold` one (17.16); the existing view cases still find `.waiting-view` and `.end-view` with the same text (17.1)
    - _Requirements: 17.1, 17.16_

  - [x] 20.21 Fix the join glow edge and let the Spirit_Glass show through the Flash
    - `look.ts` (`PHONE_CSS`), as in item 6 of the design part "Phone shell polish": `.join-header` light as `ellipse closest-side`, fading to transparent inside the box; `.signal-flash { opacity: var(--m-phone-flash-opacity) }`
    - `motion.ts`: `PHONE_FLASH_OPACITY = 0.35`; `look.ts`: `themeVars()` gets `--m-phone-flash-opacity`
    - `look.test.ts`: one example: `PHONE_CSS` uses `closest-side` for `.join-header` and sets the `.signal-flash` opacity from the variable (17.4, 18.11); keep all flash tests passing
    - _Requirements: 17.4, 18.11, 21.4_

- [x] 21. Checkpoint - Game_Phone views and Role parts
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can open `/spirit-board/phone/` on a phone to see the new views before the next group.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 22. Phone sounds and haptics
  - [x] 22.1 Add the phone sound data
    - Create `games/spirit-board/phone-sounds.ts` with `THUMP`, `CHIME`, `WHISPER` and `STING` as `SoundSpec` and `RUMBLE` as `LoopSpec`, Web Audio only, no audio file
    - `games/spirit-board/phone-sounds.test.ts`: every spec has a known wave, a peak in (0, 1] and positive times; the Whisper uses noise; the Rumble is low (20.10)
    - _Requirements: 20.10_

  - [x] 22.2 Play the Thump and the Chime
    - `phone.ts`: the Keeper's Tap_Input gets `sound: THUMP`; a Medium_Signal calls `parts.signal(CHIME)`
    - `phone.test.ts`: one Thump per Heart_Button tap, on or off the Beat (20.1); one Chime with the Flash per Medium_Signal (20.2, 21.4); no sound when the Sound_Status is not "granted" or the context is not running, and nothing later (20.9)
    - _Requirements: 20.1, 20.2, 20.9, 21.4_

  - [x] 22.3 Play the Whisper and the Sting
    - `phone.ts`: `whisper` → `audio.play(WHISPER)` and `sting` → `audio.play(STING)`, each only with sound granted and running, in a `try`
    - `phone.test.ts`: one Whisper for a new Fake_Clue and none for a repeat (20.3); one Sting per Wrong_Notice in a Role_View or the Watcher_View, none in the Waiting_View or End_View (20.6, 20.11); a playing Rumble goes on during a Sting (20.6); no sound without sound granted (20.9)
    - _Requirements: 20.3, 20.6, 20.9, 20.11, 21.4_

  - [x] 22.4 Play the Rumble
    - `phone.ts`: the kept Intensity (0 after each `joined`, updated by every reported `intensity`); a rebuild to a Guide Role_View with sound available starts `audio.loop(RUMBLE)` and sets its level by `blend(RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, intensity)` over `SOUND_RAMP_MS`; each new Intensity ramps it; a rebuild to any other view stops it in that handler
    - `phone.test.ts`: the Rumble starts at the Calm level before any notice and ramps on a notice (20.4); a notice kept from outside a Guide view is used when the Guide view shows (20.11); leaving the Guide view stops it (20.13); no Rumble without sound at the time the view is built (20.9)
    - _Requirements: 20.4, 20.9, 20.11, 20.13_

  - [x] 22.5 Add the haptic checks
    - `phone.test.ts` with a fake `navigator.vibrate` and a fake switch haptic: one Short_Buzz per Heart_Button tap inside the tap handler, before any `await`, also without sound (21.1, 21.5); no vibration for a Medium_Signal, Wrong_Notice, Beat_Cue, Intensity_Notice, Clue_Set or the Start_Tap (21.3); a haptic that throws or does nothing leaves the tap, the Thump and the Tap_Event working (21.6); the Short_Buzz is the kit Tap_Haptic with its duration (21.2)
    - Change code only if a check fails
    - _Requirements: 21.1, 21.2, 21.3, 21.5, 21.6_

  - [x] 22.6 Add the Android scare buzz
    - `games/spirit-board/motion.ts`: `SCARE_BUZZ_PATTERN = [200, 100, 400]`
    - `games/spirit-board/phone-view.ts`: `PhoneStep` gets `scareBuzz`, true only for the Phase Lost while the view is a Role_View or the Watcher_View
    - `games/spirit-board/phone.ts`: a step with `scareBuzz` calls `parts.win.navigator.vibrate([...SCARE_BUZZ_PATTERN])` only if it is a function, in a `try`, with or without sound; no switch haptic
    - `phone.test.ts`: one `vibrate([200, 100, 400])` for a Lost broadcast in a Role_View and one in the Watcher_View, also without sound (21.7); none for Won and none for Lost from the Waiting_View or the End_View (21.7); with no `vibrate` or a `vibrate` that throws, the End_View shows and nothing throws (21.8)
    - _Requirements: 21.3, 21.7, 21.8_

- [x] 23. Checkpoint - phone sounds and haptics
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 24. Game spec file and source-text checks
  - [x] 24.1 Update the Game_Spec_File outputs
    - `games/spirit-board/game.yaml`: `outputs` as in the design section "game.yaml" (spirit-board Requirement 14.8, new wording in "Changes to the spirit-board spec"); the other keys stay
    - `tests/spirit-board-files.test.ts`: the outputs case checks the new list, titled with 14.8
    - _Requirements: 23.3_

  - [x] 24.2 Add the colour, font and Theme checks
    - Create `tests/spirit-board-look-files.test.ts` (reuses `maskSource` and `withoutComments`): no colour literal or font family name, comments excluded, in any Game_Folder file other than `theme.ts` and the test files (1.2); Theme checks of the design table "Theme colours": page backgrounds ≤ 0.05 (1.3, 7.1), `darkLetter` on `wood` ≥ 3:1 (8.9), `lostLetter` on `woodLost`, and on `woodLost` under `lostShade`, above 1:1 and ≤ 1.5:1 (14.4), `lostName` on `woodLost` ≥ 3:1 (14.5), `roomLost` and `woodLost` darker than `room` and `wood` (14.3), `cream` on `phoneBg` ≥ 4.5:1 (17.13), texts over the Fog at its Frenzy opacity (7.5); `theme.ts` has no run-time import, no type-only import from outside `kit/` and no function (1.12, 23.13); each failure names the file or Theme entry and the value
    - If a check fails, move the colour or font name into `theme.ts` in this task
    - _Requirements: 1.2, 1.3, 1.12, 7.1, 7.5, 8.9, 14.3, 14.4, 14.5, 17.13, 23.2, 23.13_

  - [ ]* 24.3 Add the font folder and origin checks
    - `tests/spirit-board-look-files.test.ts`: every path in `FONT_FILES` exists in `clients/public/fonts/` and starts with the TrueType bytes; the folder holds no italic font file and no font file in another format; `OFL.txt` contains "SIL Open Font License" and a line that starts with "Copyright"; the Game_Folder files, the two game pages and their Page_Entries, comments excluded, hold no absolute web address in an import, `src`, `href`, CSS `url(` or `@font-face` source; the kit demo pages reference no font file (1.11)
    - _Requirements: 1.7, 1.8, 1.11, 23.12_

  - [ ]* 24.4 Add the number-literal check
    - `tests/spirit-board-look-files.test.ts`: the rule of the design's "Decisions" (banned TypeScript number literals next to the listed words, and CSS times, angles, scales, opacities, `@keyframes` steps) over the files of Requirement 2.3, comments excluded, naming the file and the literal; `INTENSITY_EASE_MS ≤ JUMP_SCARE_MS` (3.14)
    - If the check flags a literal, move it into `motion.ts` in this task
    - _Requirements: 2.2, 2.3, 3.14, 23.14_

  - [ ]* 24.5 Add the boundary checks
    - `tests/spirit-board-look-files.test.ts`: `games/spirit-board/rules.ts` has the SHA-256 of its content at the commit of task 14.14 (read with `git show` once while writing the test and stored in it) and every `FIELDS` entry of `board.ts` equals a table copied into the test (23.4, 5.9); `package.json` dependencies and the lockfile's package set equal those before task 1.1 (23.5); no file ending in an image or audio extension of 23.8 other than exactly `clients/public/scare/scare-face.jpg` (that one file exists, and no other image or audio file) and no `data:image` or `data:audio` text in the repository's tracked files outside `spike/` (23.8); no name from `.kiro/trademarks.txt`, case-insensitive whole word, in the Game_Folder, `PHANTOM_NAME_LIST` and the two game pages (16.1, 23.7); each game HTML page's `<body>` background equals `THEME.colours.room` and the page holds no other colour (1.13, 23.15)
    - _Requirements: 1.13, 5.9, 16.1, 23.4, 23.5, 23.7, 23.8, 23.15_

- [x] 25. Checkpoint - game spec file and source-text checks
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Confirm that every criterion number listed in Requirement 23.1 appears in at least one `describe` or `it` title, and that no test is skipped or marked `todo` (Requirements 23.1, 23.3).
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 26. Look_Check checklist
  - [x] 26.1 Write the Look_Check checklist file
    - Create `.kiro/specs/spirit-board-look/look-check.md`: the setup of Requirement 23.10 (Game_Screen at 1280 × 720 and 1920 × 1080 in Lobby, Playing with 0 letters, Playing with one letter left, Won and Lost; Game_Phone on a real iPhone and a real Android phone in portrait in every view of 17.1 and every Role_View combination of 18.15; Game_Phone at 360 × 640), the frame rate check of 22.6 (1920 × 1080, latest Chrome, 4 Role_Holders, one letter left, frames per second over 10 s, median ≥ 55), and one line per criterion number of Requirements 5 to 14, 17 to 20 and 22.6 with an empty pass or fail field
    - No screenshot and no pixel-comparison test (23.9)
    - The line for 14.1 holds: the Scare_Image shows (not the fallback face) at 1280 × 720 and 1920 × 1080, no frame edge is visible, and it is not brighter than it looks in the file. The lines for 6.11, 9.3, 17.8, 18.15 and 22.6 hold the exact setups those criteria name (8 Players with 16-grapheme names, the letters A, M, N, W and Z under the Glass_Window, the 360 × 640 page with both font sets, every Role_View with the longest Clues)
    - _Requirements: 6.11, 9.3, 17.8, 18.15, 22.6, 23.9, 23.10_

- [x] 27. Manual check - Look_Check (needs the user; nothing is coded in this task)
  - First run `npx tsc --noEmit` and `npx vitest --run`; both must pass.
  - The user starts the Server (`npm run dev:server`) and the Vite dev server (`npm run dev`) in their own terminals, shares the Vite port through the cloudflared tunnel, and goes through `.kiro/specs/spirit-board-look/look-check.md`, filling in pass or fail for each line.
  - Stop here and wait for the user's results. Any fail becomes a fix task agreed with the user.

- [x] 28. Final checkpoint
  - Run `npx tsc --noEmit` and `npx vitest --run` from the repository root: both exit with code 0 and no test is skipped or marked `todo` (Requirement 23.3).
  - Confirm that `.kiro/hooks/check.sh` reports no trademarked names from `.kiro/trademarks.txt`.
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- No task is optional. Every Correctness Property (1 to 42) has its own required sub-task right after the code it checks, and every example test that Requirement 23.1 asks for sits in the task of the code it covers.
- Each task is one commit through the PostTaskExec hook, which commits only when `.kiro/hooks/check.sh` passes. Checkpoint and manual tasks change no files.
- The Game_Screen drawing (group 11) runs before the messages and kit output groups so the user can see it early. Only task 11.10 (the Round_Host's Phantom list) was moved there from the messages group, because task 11.11 needs `host.phantoms()`. No other task in groups 9 and 11 needs the wire changes, the Phantom_Namer, the notices or the `kit/outputs` additions.
- Task 9.1 needs network access to the Google Fonts repository. It is a stop point if a font check fails.
- Task 27 is a manual check by the user. Task 13 collects the fixes that came out of the user's earlier look checks. No task after task 27 starts until the user has replied, and none after task 13 starts until all its sub-tasks are done.
- `games/spirit-board/test-arbitraries.ts` grows with each property task that needs a new generator.
- Hosting and deployment are out of scope.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"]},
    { "id": 1, "tasks": ["1.2"]},
    { "id": 2, "tasks": ["1.3"]},
    { "id": 3, "tasks": ["1.4"]},
    { "id": 4, "tasks": ["1.5"]},
    { "id": 5, "tasks": ["1.6"]},
    { "id": 6, "tasks": ["1.7"]},
    { "id": 7, "tasks": ["1.8"]},
    { "id": 8, "tasks": ["1.9"]},
    { "id": 9, "tasks": ["1.10"]},
    { "id": 10, "tasks": ["3.1"]},
    { "id": 11, "tasks": ["3.2"]},
    { "id": 12, "tasks": ["3.3"]},
    { "id": 13, "tasks": ["3.4"]},
    { "id": 14, "tasks": ["3.5"]},
    { "id": 15, "tasks": ["3.6"]},
    { "id": 16, "tasks": ["3.7"]},
    { "id": 17, "tasks": ["3.8"]},
    { "id": 18, "tasks": ["5.1"]},
    { "id": 19, "tasks": ["5.2"]},
    { "id": 20, "tasks": ["5.3"]},
    { "id": 21, "tasks": ["5.4"]},
    { "id": 22, "tasks": ["5.5"]},
    { "id": 23, "tasks": ["5.6"]},
    { "id": 24, "tasks": ["5.7"]},
    { "id": 25, "tasks": ["5.8"]},
    { "id": 26, "tasks": ["5.9"]},
    { "id": 27, "tasks": ["5.10"]},
    { "id": 28, "tasks": ["5.11"]},
    { "id": 29, "tasks": ["5.12"]},
    { "id": 30, "tasks": ["5.13"]},
    { "id": 31, "tasks": ["5.14"]},
    { "id": 32, "tasks": ["7.1"]},
    { "id": 33, "tasks": ["7.2"]},
    { "id": 34, "tasks": ["7.3"]},
    { "id": 35, "tasks": ["7.4"]},
    { "id": 36, "tasks": ["7.5"]},
    { "id": 37, "tasks": ["7.6"]},
    { "id": 38, "tasks": ["7.7"]},
    { "id": 39, "tasks": ["7.8"]},
    { "id": 40, "tasks": ["7.9"]},
    { "id": 41, "tasks": ["7.10"]},
    { "id": 42, "tasks": ["7.11"]},
    { "id": 43, "tasks": ["7.12"]},
    { "id": 44, "tasks": ["7.13"]},
    { "id": 45, "tasks": ["7.14"]},
    { "id": 46, "tasks": ["7.15"]},
    { "id": 47, "tasks": ["7.16"]},
    { "id": 48, "tasks": ["7.17"]},
    { "id": 49, "tasks": ["7.18"]},
    { "id": 50, "tasks": ["9.1"]},
    { "id": 51, "tasks": ["9.2"]},
    { "id": 52, "tasks": ["11.1"]},
    { "id": 53, "tasks": ["11.2"]},
    { "id": 54, "tasks": ["11.3"]},
    { "id": 55, "tasks": ["11.4"]},
    { "id": 56, "tasks": ["11.5"]},
    { "id": 57, "tasks": ["11.6"]},
    { "id": 58, "tasks": ["11.7"]},
    { "id": 59, "tasks": ["11.8"]},
    { "id": 60, "tasks": ["11.9"]},
    { "id": 61, "tasks": ["11.10"]},
    { "id": 62, "tasks": ["11.11"]},
    { "id": 63, "tasks": ["13.1"]},
    { "id": 64, "tasks": ["13.2"]},
    { "id": 65, "tasks": ["13.3"]},
    { "id": 66, "tasks": ["13.4"]},
    { "id": 67, "tasks": ["13.5"]},
    { "id": 68, "tasks": ["13.6"]},
    { "id": 69, "tasks": ["13.7"]},
    { "id": 70, "tasks": ["13.8"]},
    { "id": 71, "tasks": ["13.9"]},
    { "id": 72, "tasks": ["13.10"]},
    { "id": 73, "tasks": ["13.11"]},
    { "id": 74, "tasks": ["13.12"]},
    { "id": 75, "tasks": ["14.1"]},
    { "id": 76, "tasks": ["14.2"]},
    { "id": 77, "tasks": ["14.3"]},
    { "id": 78, "tasks": ["14.4"]},
    { "id": 79, "tasks": ["14.5"]},
    { "id": 80, "tasks": ["14.6"]},
    { "id": 81, "tasks": ["14.7"]},
    { "id": 82, "tasks": ["14.8"]},
    { "id": 83, "tasks": ["14.9"]},
    { "id": 84, "tasks": ["14.10"]},
    { "id": 85, "tasks": ["14.11"]},
    { "id": 86, "tasks": ["14.12"]},
    { "id": 87, "tasks": ["14.13"]},
    { "id": 88, "tasks": ["14.14"]},
    { "id": 89, "tasks": ["16.1"]},
    { "id": 90, "tasks": ["16.2"]},
    { "id": 91, "tasks": ["16.3"]},
    { "id": 92, "tasks": ["16.4"]},
    { "id": 93, "tasks": ["18.1"]},
    { "id": 94, "tasks": ["18.2"]},
    { "id": 95, "tasks": ["18.3"]},
    { "id": 96, "tasks": ["18.4"]},
    { "id": 97, "tasks": ["18.5"]},
    { "id": 98, "tasks": ["18.6"]},
    { "id": 99, "tasks": ["18.7"]},
    { "id": 100, "tasks": ["18.8"]},
    { "id": 101, "tasks": ["18.9"]},
    { "id": 102, "tasks": ["18.10"]},
    { "id": 103, "tasks": ["18.11"]},
    { "id": 104, "tasks": ["18.12"]},
    { "id": 105, "tasks": ["20.1"]},
    { "id": 106, "tasks": ["20.2"]},
    { "id": 107, "tasks": ["20.3"]},
    { "id": 108, "tasks": ["20.4"]},
    { "id": 109, "tasks": ["20.5"]},
    { "id": 110, "tasks": ["20.6"]},
    { "id": 111, "tasks": ["20.7"]},
    { "id": 112, "tasks": ["20.8"]},
    { "id": 113, "tasks": ["20.9"]},
    { "id": 114, "tasks": ["20.10"]},
    { "id": 115, "tasks": ["20.11"]},
    { "id": 116, "tasks": ["20.12"]},
    { "id": 117, "tasks": ["20.13"]},
    { "id": 118, "tasks": ["20.14"]},
    { "id": 119, "tasks": ["20.15"]},
    { "id": 120, "tasks": ["20.16"]},
    { "id": 121, "tasks": ["20.17"]},
    { "id": 122, "tasks": ["20.18"]},
    { "id": 123, "tasks": ["20.19"]},
    { "id": 124, "tasks": ["20.20"]},
    { "id": 125, "tasks": ["20.21"]},
    { "id": 126, "tasks": ["22.1"]},
    { "id": 127, "tasks": ["22.2"]},
    { "id": 128, "tasks": ["22.3"]},
    { "id": 129, "tasks": ["22.4"]},
    { "id": 130, "tasks": ["22.5"]},
    { "id": 131, "tasks": ["22.6"]},
    { "id": 132, "tasks": ["24.1"]},
    { "id": 133, "tasks": ["24.2"]},
    { "id": 134, "tasks": ["24.3"]},
    { "id": 135, "tasks": ["24.4"]},
    { "id": 136, "tasks": ["24.5"]},
    { "id": 137, "tasks": ["26.1"]}
  ]
}
```
