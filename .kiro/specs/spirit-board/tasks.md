# Implementation Plan: spirit-board

Folder layout (task 24, a move with no behaviour change; tasks 1 to 23 keep the old paths). Old → new under `games/spirit-board/`:
`rules/` rules, board, clues, names, random, wire, intensity · `host/` round-host, phantom-bot, phantom-names, seat-rows · `screen/` screen-frame, screen-fx, screen-sounds, scene-layout, lobby-view, round-view · `screen/draw/` draw-board, draw-candle, draw-effects, draw-ends, draw-heart, draw-planchette, draw-room · `phone/` phone-view, phone-parts, phone-fx, phone-sounds, guide-dial, grant-dots · `look/` look, fonts, motion, motion-paths, blend, flash-guard, and the Theme colour test colour.test.ts · `kit/look/colour.ts` (with RED_SATURATED_SHARE and RED_MEASURE_FACTOR from constants.ts, and its maths tests in `kit/look/colour.test.ts`). At the root stay game.yaml, constants.ts, theme.ts, screen.ts, phone.ts and test-arbitraries.ts. Each `.test.ts` moves with its file.

## Overview

The plan builds Spirit Board in TypeScript, one small commit per task. Task 1 checks that the two new page paths load in dev and production mode before any other work. Then come the kit and shell groundwork (the Phantom move with its import rules, the server redirects, the configurable phone path, the Screen_Shell and Phone_Shell split), the pure game modules with their tests, the Round_Host and the phone view logic, and the two game pages with plain drawing. That reaches a playable Round on a real Screen and phones with the "share roles" Seat_Mode (task 13, a manual check by the user). Group 14 holds the fixes from the play test of task 13: the new Role_Pairs, and the Seer's Letter_Number with its Clue_Blink. Solo mode with Phantoms and the `tests/` game tests follow right after, then the Game_Spec_File and the file checks, and polish (feedback effects, sounds, ghost reveal, jump scare, art) comes last.

After each task the PostTaskExec hook (`.kiro/hooks/auto-commit.sh`) runs `.kiro/hooks/check.sh` (exact dependency versions, `kit/` does not import `games/`, no trademarked names, `tsc --noEmit`, `vitest --run`) and commits only if every check passes. Each task is run by its own sub-agent (`run-task-groups.md`). So every task is self-contained and leaves the repo compiling with all tests green:

- The Phantom move (3.1) updates every importer, `tsconfig.json` and `tests/imports.test.ts` in the same task.
- The shell splits (3.4, 3.5) keep the kit demo pages working in the same task.
- Until task 16.5, `start()` of the Round_Host returns `"ignored"` when Phantoms would be needed (1 Human_Player, or 2–3 with "fill with Phantoms"). Task 16.5 adds the Phantom seats.
- Until task 20.1, the screen feedback state has no jump scare, so "Play again" shows at once in the Lost Phase. Task 20.1 adds the scare timer and its tests.
- The game page HTML files get their `<script>` tags only in the tasks that create the start scripts (11.3, 11.5).

All code follows the steering and the design: no enums, namespaces or parameter properties; `import type` for types; relative imports end in `.ts`; unit tests sit next to the code. The pure files of the design's file layout (`constants.ts`, `random.ts`, `board.ts`, `names.ts`, `clues.ts`, `rules.ts`, `wire.ts`, `phantom-names.ts`, `round-host.ts`, `phantom-bot.ts`, `screen-fx.ts`, `phone-view.ts`) contain none of the banned words of Requirement 13.2 in code, including property names (the Shake_Window is `shake.open`). Every property test uses fast-check with `{ numRuns: 100 }` or more and a `// Feature: spirit-board, Property N: <title>` comment. The changes in `clients/` and `server/` stay inside the list of Requirement 14.7, and `clients/` and `server/` never contain a Role name (Requirement 14.3).

## Tasks

- [x] 1. Page path check
  - [x] 1.1 Add the two game pages and their Vite entries, then check all 4 paths in dev and production mode
    - Create `clients/spirit-board/index.html` (`<title>Spirit Board</title>`) and `clients/spirit-board/phone/index.html` (`<title>Spirit Board – phone</title>`), each with `<body style="background:#07060a">`, a `<div id="app">` and at most one line of placeholder text, no stylesheet and no `<script>` tag, as in the design section "Pages, Vite and the Server"
    - `vite.config.ts`: add two `rolldownOptions.input` entries for the two pages (for example `spiritBoard` and `spiritBoardPhone`); change nothing else
    - Only if `npm run build` fails because a page has no script: create `clients/screen/spirit-board.ts` and `clients/phone/spirit-board.ts` holding only `export {};`, add `<script type="module" src="/screen/spirit-board.ts">` and `<script type="module" src="/phone/spirit-board.ts">` to the pages (root path, not a relative path such as `./spirit-board.ts` (see 65a0a85)), and say so in the report
    - Dev check: start `npx vite --port 5199 --strictPort` as a background process, then `curl -s -o /dev/null -w "%{http_code}"` and `curl -s` for `/`, `/phone/`, `/spirit-board/` and `/spirit-board/phone/` on port 5199. Each must return 200; `/` and `/phone/` must have a `<title>` without "Spirit Board"; the two game paths must have their "Spirit Board" titles. Stop the background process afterwards
    - Production check: run `npm run build`, then start `PORT=3999 npm start` as a background process, and run the same 4 checks on port 3999. Stop the background process afterwards
    - Run `npx tsc --noEmit` and `npx vitest --run`; both must pass
    - IF ANY CHECK FAILS: stop at once. Do not try workarounds in other files (server, middleware, other pages). Report the failing path, the mode, the status code and the output to the user, and start no other task until the user answers
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.7_

- [x] 2. Checkpoint - page paths
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - If task 1.1 reported a failing path check, do not go on; wait for the user.

- [x] 3. Kit and shell groundwork
  - [x] 3.1 Move the Phantom class to kit/phantoms/ and update the import rules
    - `git mv phantoms/phantom.ts kit/phantoms/phantom.ts` and `git mv phantoms/phantom.test.ts kit/phantoms/phantom.test.ts`; change their imports from `../kit/sync/…` and `../kit/inputs/…` to `../sync/…` and `../inputs/…`; the class itself does not change; remove the empty `phantoms/` folder
    - Update every importer found by a grep for `phantoms/phantom`: `tests/helpers/test-server.ts`, `tests/controller.test.ts`, `tests/relay.test.ts` and any other file
    - `tsconfig.json`: drop `"phantoms"` from `include`
    - `tests/imports.test.ts`, as in the design section "Dependency rules": the `phantoms` rule becomes the `kit/phantoms/` rule (`kit/sync/`, the Pure_Controller_Files, `kit/phantoms/`); `games/spirit-board/` non-test files may import only `kit/lobby/`, `kit/sync/`, `kit/inputs/`, `kit/outputs/`, `kit/phantoms/` and the Game_Folder, no package and no `node:` module; `games/spirit-board/*.test.ts` and `test-arbitraries.ts` may also import `vitest` and `fast-check`; `clients/` may import `kit/` except `kit/phantoms/`, its own area and `uqr`, and from `games/` only `games/spirit-board/screen.ts` in `clients/screen/spirit-board.ts` and `games/spirit-board/phone.ts` in `clients/phone/spirit-board.ts`; the import kinds include `import type`, `export … from` and dynamic `import()`
    - Update the cases: the "reasonable set of files" check lists `kit/phantoms/` instead of `phantoms/`; fake cases using `phantoms/a.ts` move to `kit/phantoms/a.ts`; `tests/a.test.ts` importing `../kit/phantoms/phantom.ts` is allowed; `clients/phone/a.ts → games/spirit-board/phone.ts` is a violation; `clients/phone/spirit-board.ts → games/spirit-board/phone.ts` and `clients/screen/spirit-board.ts → games/spirit-board/screen.ts` are allowed; `clients/screen/spirit-board.ts → games/spirit-board/rules.ts` is a violation; `games/spirit-board/a.ts → ../../kit/phantoms/phantom.ts` is allowed and `→ "ws"`, `→ "node:fs"` and `→ ../../clients/screen/shell.ts` are violations; `games/spirit-board/a.test.ts → "fast-check"` is allowed
    - Add a check that no top-level `phantoms/` folder exists
    - _Requirements: 12.3, 14.1, 14.2, 14.6, 14.9_

  - [x] 3.2 Redirect /spirit-board and /spirit-board/phone in the Server
    - `server/static-files.ts`: the `/phone` redirect becomes a set of the three exact paths `/phone`, `/spirit-board` and `/spirit-board/phone`, each answered with 301 to the path plus `/`, query string unchanged, for GET and HEAD, as in the design section "Pages, Vite and the Server"
    - `server/static-files.test.ts`: `/spirit-board/` and `/spirit-board/phone/` serve their `index.html` from a temp static dir; `/spirit-board` and `/spirit-board/phone?room=ABCD` redirect with 301 to `/spirit-board/` and `/spirit-board/phone/?room=ABCD`, for GET and HEAD; `/spirit-board/x` is not redirected; the `/phone` cases still pass
    - _Requirements: 1.1, 1.6_

  - [x] 3.3 Make the phone path of the Join_URL configurable
    - `clients/screen/room-view.ts`: `joinUrl(base, origin, code, phonePath = "/phone/")`, and the `room` state takes an optional `phonePath`, as in the design section "Screen_Shell: clients/screen/shell.ts"
    - `clients/screen/room-view.test.ts`: one case with `"/spirit-board/phone/"` gives `<base>/spirit-board/phone/?room=<code>`; the existing cases (no phone path) are unchanged
    - _Requirements: 1.3, 1.5_

  - [x] 3.4 Split the Screen_Shell out of the kit demo Screen_Client
    - Create `clients/screen/shell.ts` with `ScreenShell` and `startScreenShell({ doc, win, phonePath, playerExtra? })` as in the design section "Screen_Shell: clients/screen/shell.ts": move the session store, `wsUrl`, the Screen_Link with its socket, timer and wake ports, the status texts, the room-lost banner, "Try again", the room view (with `phonePath`), the localhost and HTTPS warnings, "server full", the Player list view, `pagehide` / `pageshow`, `?new=1` and the first `start()` from `clients/screen/main.ts` unchanged
    - `clients/screen/main.ts` keeps only the kit demo: `startScreenShell({ phonePath: "/phone/", playerExtra })`, the shell elements appended in today's order, then "New room", the Delay_Stats_Panel and the Debug_Controls as now
    - The kit demo Screen_Client behaves as before; all existing tests pass and `npm run build` succeeds
    - _Requirements: 1.5, 1.10, 14.7_

  - [x] 3.5 Split the Phone_Shell out of the kit demo Phone_Client
    - Create `clients/phone/shell.ts` with `PhoneShellParts` and `startPhoneShell({ doc, win, createGame })` as in the design section "Phone_Shell: clients/phone/shell.ts": move the token store, the Phone_Link, the AudioOut, Flash, haptics, the start / join / joining / reconnecting / ended views, the Away overlay, the Upright_Note, the grants lines, the Start_Tap with `keepWakeLock`, the `room` query parameter rejoin and `pagehide` / `pageshow` from `clients/phone/main.ts` unchanged; `createGame` is called once, after the Start_Tap and before the first join or rejoin; `signal()` runs the Signal_Output and applies `signal-not-running` to the Sound_Status
    - `clients/phone/main.ts` keeps the kit demo: a `createGame` that wraps today's Demo_Controller logic (create on `joined`, dispose on `joining`, `reconnecting` and `ended`, `delay` → `showDelay`, `private` / `broadcast` → `command`)
    - The kit demo Phone_Client behaves as before; all existing tests pass and `npm run build` succeeds
    - _Requirements: 1.9, 14.7_

- [x] 4. Checkpoint - kit and shell groundwork
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 5. Pure game basics (`games/spirit-board`)
  - [x] 5.1 Add the constants and the seeded random generator
    - `games/spirit-board/constants.ts` with every constant of the design section "constants.ts (pure)"
    - `games/spirit-board/random.ts` with `Rng`, `seedRng`, `nextRandom`, `randomInt`, `randomRange`, `shuffle` (mulberry32, Fisher–Yates, new array) as in the design section "random.ts (pure)"
    - `games/spirit-board/random.test.ts`: the same seed gives the same sequence; values in [0, 1); `seedRng` of NaN and Infinity gives 0; `randomInt` stays in 0..n−1; `shuffle` keeps the elements and does not change its input
    - _Requirements: 3.1, 13.1_

  - [x] 5.2 Add the Board layout and the Name_List
    - `games/spirit-board/board.ts` with `BOARD_W`, `BOARD_H`, `POINTER_START`, `Rect`, `FieldId`, `FIELDS`, `fieldAt`, `letterAt`, `letterPos` as in the design section "board.ts (pure)" and the layout values of "Values chosen in design"
    - `games/spirit-board/names.ts` with `NAME_LIST` (the 12 names)
    - `games/spirit-board/board.test.ts`: no two fields overlap or touch; `POINTER_START` is in no field; every letter A–Z has exactly one field; `fieldAt` includes the edges; `letterAt` gives null for YES, NO and empty space; every name in `NAME_LIST` has 4–6 letters A–Z
    - _Requirements: 4.8, 5.6, 5.9_

  - [x] 5.3 Add the Clue_Phrase_List, matchSet and the clue makers
    - `games/spirit-board/clues.ts` with `Clue`, `ROW_WORDS`, `PART_WORDS`, `PART_COLUMNS`, `NEIGHBOUR_WORDS`, `allClues`, `matchSet`, `makeRealClue`, `makeFakeClue` as in the design section "clues.ts (pure)"; `allClues` builds each `letters` with `matchSet`
    - `games/spirit-board/clues.test.ts`: `matchSet` examples for every zone of both rows, `"beside the A"`, `"beside the M"`, `"beside the N"`, `"beside the G"`, and unknown texts give null; the longest text has at most 40 characters; `makeFakeClue` never returns the Real_Clue's text
    - _Requirements: 6.6, 6.7_

  - [x] 5.4 Add property test for well-formed Clues
    - Create `games/spirit-board/test-arbitraries.ts` with seed, Ghost_Name and Spelled_Letters generators; test in `games/spirit-board/rules.test.ts` (created here; the design keeps all Requirement 13.3 titles in this file) with an `it` or `describe` title that contains "6.6"
    - **Property 8: Every Clue is well formed**
    - **Validates: Requirements 6.6**

  - [x] 5.5 Add property test for the Match_Set from the text alone
    - Test in `games/spirit-board/rules.test.ts` with a title that contains "6.7"; generate strings that are not Clue texts as well
    - **Property 9: A Clue's text alone gives its Match_Set**
    - **Validates: Requirements 6.7**

- [x] 6. Checkpoint - pure game basics
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 7. Rules (`games/spirit-board/rules.ts`)
  - [x] 7.1 Add the Round_State types, dealing and startRound
    - `games/spirit-board/rules.ts` with `Role`, `ROLES`, `Phase`, `SeatMode`, `Seat`, `Holders`, `Vec`, `ShownClue`, `RoundState`, `Report`, `CallResult` (design sections "rules.ts (pure)" and "Data Models"), `phantomsNeeded`, `dealRoles` (the seat table), `startRound`, `rolesOf`, `clueSet`, `nextLetter`; a `step` that returns its input unchanged with an empty report for now, so the type is usable by later tasks
    - `startRound` seeds the generator, deals, draws the Ghost_Name, the 6 Dark_Letters (one letter of the name, then 5 of the other 25), sets `litUntil = now`, `candle = CANDLE_START_MS`, the Pointer at `POINTER_START`, `tilt = [0, 0]`, the first Drift and Medium_Signal times, and the first Clue_Set (one Real_Clue, the Fake_Clue chance and time drawn as in the design table)
    - `games/spirit-board/rules.test.ts` examples: 0 humans gives `{ ok: false, why: "no-players" }` (3.11); a wrong Phantom count gives `"phantom-count"`; one example per row of the seat table (3.2–3.5; the "share" rows are changed by 14.1, the new Role_Pairs); Guide and Seer differ except with 1 human, or 2 humans in "share" (3.13); no Phantom gets Guide or Seer (3.6); `rolesOf` returns Roles in `ROLES` order; the Round starts with an empty `spelled`, `candle = 180000`, the Pointer at the centre, no open Shake_Window and `litUntil ≤ now` (4.8, 7.9, 8.1)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.11, 3.13, 4.8, 5.9, 6.1, 7.9, 8.1_

  - [x] 7.2 Add property test for dealing
    - Add Seat list (1–8 distinct Slots), Seat_Mode and Phantom id generators to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/rules.test.ts` with a title that contains "3.9"
    - (updated by 14.1: the assertions follow the new Role_Pairs, Guide and Seer, and Medium and Keeper, and the Guide and Seer rule of 3.13)
    - **Property 1: Dealing follows the seat table**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9, 3.13**

  - [ ]* 7.3 Add property test for the Round start state
    - Test in `games/spirit-board/rules.test.ts`
    - **Property 2: A Round starts in the defined state**
    - **Validates: Requirements 4.8, 5.9, 5.11, 6.1, 7.9, 8.1**

  - [x] 7.4 Add Guide movement, Drift, burn and the Lost check to step
    - `rules.ts`: `guideVelocity`, `applyTilt` (only from `holders.guide`, only a Tilt_Value of two whole numbers in −90..90), and `step` parts 1, 2, 3, 5 and 9 of the design (step length to `dt`, Drift change, move and clamp, burn, end check with Won before Lost); every function returns its input unchanged when the Phase is not Playing
    - `rules.test.ts` examples: tilt directions and the speed curve at 4°, 17° and 30° (4.2); a Drift step is at most `0.5 × POINTER_MAX_SPEED × dt` (4.3); a tilt from a non-Guide and a broken payload change nothing (4.5, 4.9); negative, NaN and Infinity step lengths count as 0 (4.7); the Candle reaches 0 at start + 180000 ms and the Phase becomes Lost in that call (8.2, 9.2)
    - _Requirements: 4.1, 4.2, 4.3, 4.5, 4.7, 4.9, 8.2, 9.2_

  - [x] 7.5 Add property test for the Board bounds
    - Add Round_State (crafted Pointer and Drift), Tilt_Value and step length (0, negative, NaN, Infinity, very large) generators to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/rules.test.ts` with a title that contains "4.4"
    - **Property 4: The Pointer never leaves the Board**
    - **Validates: Requirements 4.4, 4.7**

  - [ ]* 7.6 Add property test for Guide movement
    - Test in `games/spirit-board/rules.test.ts`
    - **Property 3: Guide movement is direction-true, monotone and frame-rate independent**
    - **Validates: Requirements 4.2, 4.3, 4.7**

  - [ ]* 7.7 Add property test for applyTilt
    - Add broken tilt payload generators to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/rules.test.ts`
    - **Property 5: Only a valid tilt from the Guide changes the tilt**
    - **Validates: Requirements 4.1, 4.5, 4.9**

  - [x] 7.8 Add holding, Locks, Won and the Clue_Set changes to step
    - `rules.ts`: `step` part 4 (hold and Lock with `blocked`, Lockable_Letters by `litUntil`, correct Lock appends, wrong Lock costs `WRONG_LOCK_COST_MS` and sets `report.wrongLock`, a correct Lock makes a new Clue_Set and sets `cluesChanged`) and part 8 (show the pending Fake_Clue at `fakeAt`); the Won check of part 9 now applies
    - `rules.test.ts` examples, each with the criterion number in its title: Lock at exactly 2000 ms of hold in the same step (5.1); correct Lock appends and costs nothing (5.2); wrong Lock costs 10000 ms once and leaves `spelled` (5.3); OTTO's double T needs the Pointer to leave and come back (5.4); leaving the field and the Screen time reaching `litUntil` on a Dark_Letter reset the hold (5.5); YES, NO and empty space count nothing (5.6); `wrongLock` is reported only in the call of the wrong Lock (5.12); the last letter sets Won in that call (9.1); Candle 0 sets Lost (9.2); the last letter and the Candle reaching 0 in one call give Won (9.3); a correct Lock replaces the Clue_Set and a wrong one keeps it (6.8, 6.9); the Fake_Clue shows at `fakeAt` before or after the Real_Clue and stays (6.2, 6.11)
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.10, 5.12, 6.2, 6.8, 6.9, 6.11, 9.1, 9.2, 9.3_

  - [x]* 7.9 Add property test for Locks
    - Add step-sequence generators (tilts, step lengths) and crafted Dark_Letters and `litUntil` to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/rules.test.ts` against a reference hold model
    - **Property 7: Locks match the hold model**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.10, 5.12**

  - [ ]* 7.10 Add property test for Clue_Set changes
    - Test in `games/spirit-board/rules.test.ts`
    - **Property 10: The Clue_Set changes only as specified**
    - **Validates: Requirements 6.2, 6.8, 6.9, 6.11**

  - [x] 7.11 Add Beats, Missed_Beats and Keeper taps
    - `rules.ts`: `step` part 6 (one cue for the latest newly reached Beat, every ended Beat_Window judged) and `applyEvent` for a tap from `holders.keeper` (On_Beat_Tap, Extra_Tap or Off_Beat_Tap as in the design; only a tap outside every window costs), followed by the end check; taps and votes from others change nothing
    - `rules.test.ts` examples, each with the criterion number in its title: taps are judged by the received Screen time in order (8.3); taps at exactly Beat − 150 and Beat + 350 are on the beat (8.4); a tap at 849 ms and a tap outside every window each cost 1000 ms (8.5); a second tap in a kept window returns the state unchanged, costs nothing and reports `offBeat: 0` (8.16); a Missed_Beat costs 1000 ms on the first step after Beat + 350, and one step passing 3 windows counts 3 misses and reports one cue for the latest Beat (8.6, 8.9); a tap from a non-Keeper changes nothing (8.7); each report's `offBeat` and `missed` equal the costs subtracted in that call (8.14)
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 8.7, 8.9, 8.14, 8.16_

  - [x] 7.12 Add property test for Beat accounting
    - Add a generator for time-ordered steps and Keeper taps (at most 60 s, at most 40 taps) to `games/spirit-board/test-arbitraries.ts`, with every letter dark and unlit; test in `games/spirit-board/rules.test.ts` with a title that contains "8.10", against a reference Beat_Window model
    - **Property 12: Beat accounting is exact**
    - **Validates: Requirements 8.2, 8.3, 8.4, 8.5, 8.6, 8.10, 8.16**

  - [ ]* 7.13 Add property test for Beat_Cues
    - Test in `games/spirit-board/rules.test.ts`
    - **Property 14: One Beat_Cue per step, for the latest Beat**
    - **Validates: Requirements 8.9**

  - [x] 7.14 Add Medium_Signals, Shake_Windows and Medium shakes
    - `rules.ts`: `step` part 7 (close a window after `open.end`, open one when `now ≥ shake.nextAt`, `report.signal`, gaps from `SIGNAL_GAP_MS`) and `applyEvent` for a shake from `holders.medium` (inside the window: `litUntil = now + LIGHT_TIME_MS`, close, next gap; lit with no window: nothing; otherwise Off_Flash_Shake costing `OFF_FLASH_COST_MS`), followed by the end check
    - `rules.test.ts` examples, each with the criterion number in its title: a shake inside the window and exactly at `open.end` lights the Dark_Letters for 5000 ms and closes the window (7.3); a window passing with no shake closes and changes neither `litUntil` nor the Candle (7.4); a shake with no window costs 1000 ms once (7.5); a shake from a non-Medium changes nothing (7.7); a shake while lit with no window changes nothing (7.10); the first signal comes one gap after start and none while a window is open (7.1, 7.2)
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.7, 7.10_

  - [ ]* 7.15 Add property test for Medium_Signal gaps
    - Test in `games/spirit-board/rules.test.ts`
    - **Property 11: Medium_Signals follow the gap rule**
    - **Validates: Requirements 7.1, 7.2**

  - [x] 7.16 Add property test for the Candle
    - Add a mixed call-sequence generator (steps, tilts, taps and shakes from any sender, Player list changes) to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/rules.test.ts` with a title that contains "8.11" (and "8.14" for the per-call drop check)
    - **Property 13: The Candle never rises, and every drop is reported**
    - **Validates: Requirements 8.11, 8.14**

  - [x] 7.17 Add Player list changes, linkDown and the frozen finished Round
    - `rules.ts`: `playersChanged` (holders not in the list become `null`; Guide missing or not `"connected"` → `tilt = [0, 0]`; dropped holders keep their Roles) and `linkDown` (Guide tilt `[0, 0]`), as in the design
    - `rules.test.ts` examples: Guide drop, Guide leave and `linkDown` reset the tilt (4.10); a dropped holder keeps its Roles and its taps count after rejoin (11.5); a holder who leaves makes the Role unheld and no one's inputs count for it (11.10); in Won and Lost every function returns the same state object and an empty report (9.8); two calls with deep-equal frozen arguments give deep-equal results (13.1)
    - _Requirements: 4.10, 9.8, 11.5, 11.10, 13.1_

  - [ ]* 7.18 Add property test for the frozen finished Round
    - Test in `games/spirit-board/rules.test.ts`
    - **Property 15: A finished Round is frozen**
    - **Validates: Requirements 9.8, 9.9, 9.11**

  - [ ]* 7.19 Add property test for purity
    - Test in `games/spirit-board/rules.test.ts` with deeply frozen inputs
    - **Property 16: The Rules are pure**
    - **Validates: Requirements 3.1, 13.1**

- [x] 8. Checkpoint - Rules
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Confirm that `games/spirit-board/rules.test.ts` has a `describe` or `it` title containing each of 3.9, 4.4, 5.1–5.6, 5.12, 6.6, 6.7, 7.3–7.5, 8.3–8.6, 8.10, 8.11, 8.14, 8.16 and 9.1–9.3 (Requirement 13.3).
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 9. Round_Host and phone logic (pure)
  - [x] 9.1 Add the host and phone payloads
    - `games/spirit-board/wire.ts` with `WireClue`, `HostMsg`, `PhoneMsg`, `rolesMsg`, `cluesMsg`, `parseHostMsg`, `isStateRequest` as in the design section "wire.ts (pure)"; the parsers never throw and accept only the exact shapes
    - `games/spirit-board/wire.test.ts` examples: each `HostMsg` kind parses; a Fake_Clue has `f: 1` and a Real_Clue has no `f` (6.3); an unknown `k`, an unknown Role, `f: 2` and an extra field give null; `{ k: "sync" }` is a State_Request and `{ k: "sync", x: 1 }` is not
    - _Requirements: 6.3, 10.11, 11.1_

  - [ ]* 9.2 Add property test for the payloads
    - Add `HostMsg` and one-change mutation generators to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/wire.test.ts`
    - **Property 17: Host payloads round-trip and the parser is exact**
    - **Validates: Requirements 6.3, 10.11**

  - [x] 9.3 Add the Round_Host core without Phantom seats
    - `games/spirit-board/constants.ts`: add `MAX_STEP_MS = 100` (longest gap the Round_Host passes to one `step` call), as in the design section "constants.ts (pure)"
    - `games/spirit-board/round-host.ts` with `HostLink`, `RoundHostDeps` (`link`, `now`, `every`, `random`; no `newPhantom` yet), `HostView`, `RoundHost` and `createRoundHost` as in the design section "round-host.ts (pure)": the 20 ms tick from creation to `dispose()`; `humans()`; `start(mode)` (ignored unless Lobby, `"ready"` and a room; snapshot of the connected humans; deal at once with `seed = Math.floor(random() * 2**32)`, always a whole number, never a fraction; returns `"ignored"` while `phantomsNeeded > 0`, until task 16.5); on deal: one `lock()`, Phase Playing, `lastStep = now`, one roles message per Role_Holder (with the Clue_Set for the Seer) and one `watch` per other connected Player, then `playersChanged`; each tick splits the gap `now − lastStep` into sub-steps of at most `MAX_STEP_MS` (100 ms), each `step(state, t, len)` with its own advancing `t`, so a letter can only lock if the Pointer really held it; a gap of 0 or less runs no sub-step; the sub-step reports of one tick are merged into one (latest `beat`, `signal` and `cluesChanged` if any sub-step set them, `missed`, `offBeat` and `offFlash` added up, last `wrongLock`; `ended` stops the loop), so there is one Beat_Cue per tick; then `lastStep = now`; Call_Result routing of the merged report (`beat` → Keeper, `signal` → `signalCommand()` to the Medium, `cluesChanged` → Seer, `ended` → one broadcast `{ k: "phase", ph, name }`, nothing for unheld Roles, non-empty reports to `onReport`); when a report has `ended` set, the Round_Host sends only that one end broadcast and no beat, signal or clues message from that report (9.9); `playAgain()` in Won or Lost → Phase Lobby, `unlock()` and the Lobby broadcast
    - `games/spirit-board/round-host.test.ts` with a fake `HostLink`, a manual scheduler and clock: `humans()` counts only connected Players (2.2); exactly one lock and `startedAt` = deal time (2.5); second Start while Playing is ignored (2.8); roles first, one per holder and Watcher, no foreign ids (3.7); late joiner is not dealt (3.12); every broadcast is a phase message and no Clue text or Role goes out by broadcast (3.10, 6.10, 7.8); Beat_Cue, Medium_Signal and Clue_Set go to the right holder only (6.3, 7.1, 8.9); one end broadcast (9.6); no Beat_Cue or signal after the end (9.9); an ended report sends no beat, signal or clues message, only the end broadcast (9.9); one 2200 ms gap in which the Pointer moves off a letter does not lock it (5.1, 8.6); two Rounds started with different `random()` values get different names or Dark_Letters (5.9); "not sent" results are not retried (8.13, 11.6); Play again returns to Lobby with unlock and broadcast and the same room (9.7)
    - _Requirements: 2.2, 2.5, 2.8, 3.7, 3.10, 3.12, 5.1, 5.9, 6.3, 6.10, 7.1, 7.8, 8.6, 8.9, 8.13, 9.6, 9.7, 9.9, 11.6, 13.8_

  - [x] 9.4 Add the Round_Host link events and State_Request replies
    - `round-host.ts`: `onInput` → `applyTilt` while Playing; `onEvent` → State_Request reply (Playing holder → `rolesMsg` with the current Clue_Set for a Seer; Playing non-holder → `watch`; Lobby → `{ k: "phase", ph: "lobby" }`; Won / Lost → phase with the name), else `parseEvent` and `applyEvent` with `now()` while Playing and act on the result; `onPlayers` → `playersChanged` while Playing; `onStatus` `"ready"` in Lobby → `unlock()` and the Lobby broadcast, any other status while Playing → `linkDown`, and the tick keeps stepping
    - `round-host.test.ts`: unlock and Lobby broadcast on each `"ready"` in Lobby, including the first after page load (2.6, 11.7); each State_Request reply kind, one message each (11.2, 11.3, 11.4); a dropped holder keeps its Roles under the same Player_Id and its later taps count (11.5); the Guide tilt resets on link loss and the Candle keeps burning while not `"ready"` (4.10, 8.13); an unheld Role gets no messages (11.10)
    - _Requirements: 2.6, 4.1, 4.10, 8.3, 8.13, 11.2, 11.3, 11.4, 11.5, 11.7, 11.10_

  - [x] 9.5 Add the phone view reducer
    - `games/spirit-board/phone-view.ts` with `PhoneView`, `PhoneStep`, `nextPhoneView` as in the design section "phone-view.ts (pure) and phone.ts", following its table row by row
    - `games/spirit-board/phone-view.test.ts`: one example per table row, including wrong-view `signal`, `beat` and `clues`, broadcast `roles`, and an unreadable payload (10.1, 10.5, 10.6, 10.7, 10.10, 10.11)
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.10, 10.11_

  - [ ]* 9.6 Add property test for the phone views
    - Add phone event sequence generators to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/phone-view.test.ts`
    - **Property 18: Phone views show only what the Roles allow**
    - **Validates: Requirements 10.1, 10.3, 10.4, 10.5, 10.11**

  - [x] 9.7 Add the basic screen feedback state
    - `games/spirit-board/screen-fx.ts` with the `Fx` type of the design section "screen-fx.ts (pure)", `fxReport`, `fxFrame` (for now: drain the queue, heart pulse and `"heart"` sound once per newly reached Beat while Playing, `resetPointer` on the first frame of a new `startedAt`; no wrong flash, flicker or scare yet), `smoothToward`, `showSeatChoice`, `playAgainShown` (Won, or Lost once `now ≥ scareUntil`); `fxFrame` never reads `signal`, `shake` or `offFlash`
    - `games/spirit-board/screen-fx.test.ts`: heart pulse once per new Beat, once for the latest when a frame passes several, none in Won or Lost (8.12, 9.9); `resetPointer` once per Round (4.8); `smoothToward` moves 30 % of the way (4.6); `showSeatChoice` is true only for 2 and 3 (2.3, 2.10); `playAgainShown` is false in Lobby and Playing (9.10)
    - _Requirements: 2.3, 2.10, 4.6, 4.8, 7.11, 8.12, 9.9, 9.10_

  - [ ]* 9.8 Add property test for Pointer smoothing
    - Test in `games/spirit-board/screen-fx.test.ts`, positions generated inline
    - **Property 6: Pointer smoothing moves part of the way**
    - **Validates: Requirements 4.6**

- [x] 10. Checkpoint - Round_Host and phone logic
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 11. Playable game pages
  - [x] 11.1 Add the page look and the plain Board drawing
    - `games/spirit-board/look.ts` with `BACKGROUND = "#07060a"` and the CSS text for both pages (including the Fake_Tell flicker class and the heart pulse class: scale 1.25 and brighter for 250 ms)
    - `games/spirit-board/board-draw.ts`: canvas drawing scaled to fit of the Board fields and letters, Dark_Letters dimmer but readable unless `now < litUntil`, YES and NO, the Pointer, the hold mark on `hold.letter` filled to `hold.ms / LOCK_HOLD_MS`, the blanks with the Spelled_Letters, the Candle with length `max(0, candle) / CANDLE_START_MS`, a heart that can pulse, and in Won and Lost the Ghost_Name in plain text; no Clue text and nothing tied to a Player's Role
    - A small test with a fake 2D context: the hold mark is drawn only on a Lockable_Letter not blocked and is empty at hold 0 (5.7); blanks equal the name length with the Spelled_Letters left to right (5.8); a Candle of 0 or less is drawn fully burned (8.8)
    - _Requirements: 1.7, 5.7, 5.8, 6.5, 7.6, 8.8_

  - [x] 11.2 Add the Game_Screen module
    - `games/spirit-board/screen.ts` with `ScreenParts` and `mountSpiritBoardScreen` as in the design section "screen.ts, board-draw.ts, look.ts, screen-sounds.ts": Round_Host with `performance.now()`, `setInterval` and `Math.random`; the lobby layer (title, task text "A spirit is here. Find its name before the candle dies.", the shell's room and Player list, the Seat_Mode radios shown by `showSeatChoice` with "share roles" first and the choice kept for the page, the Start button disabled with 0 connected humans); the Start handler calls `parts.audio.unlock()` first in a `try` without awaiting it, then `host.start(mode)`; one `requestAnimationFrame` loop with `fxFrame`, `smoothToward` and `board-draw.ts`; the Player list hidden while Playing; "Play again" by `playAgainShown`; no Start button and no Seat_Mode choice outside Lobby; the `<style>` from `look.ts`
    - A test with a fake `Document` / `Window`, a fake link and fake audio: Start is disabled with 0 humans and ignores presses (2.2); `audio.unlock` is called before `host.start` in the same handler, and a throwing unlock still starts (2.4, 2.11); the Seat_Mode choice keeps its selection when hidden and shown again (2.3); the lobby shows no Role, no Clue and no locked letter (2.7, 3.8); Start and the Seat_Mode choice are hidden while Playing (2.9)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.7, 2.9, 2.10, 2.11, 3.8, 4.6, 4.8, 6.5, 7.11, 8.12, 9.10_

  - [x] 11.3 Add the Game_Screen Page_Entry
    - `clients/screen/spirit-board.ts`: create the kit `AudioOut` for the page, call `startScreenShell({ doc, win, phonePath: "/spirit-board/phone/" })`, and pass the shell parts to `mountSpiritBoardScreen`; no "New room", no Delay_Stats_Panel, no D-key toggle, no Debug_Controls, no Role name
    - `clients/spirit-board/index.html`: add `<script type="module" src="/screen/spirit-board.ts">` (if 1.1 did not already); root path, not a relative path such as `./spirit-board.ts` (see 65a0a85)
    - `tests/imports.test.ts`: `clients/screen/spirit-board.ts` imports no `main.ts`, `debug-controls.ts` or `delay-panel.ts` (1.8, 1.10)
    - `npm run build` succeeds
    - _Requirements: 1.3, 1.8, 1.10, 14.2, 14.10_

  - [x] 11.4 Add the Game_Phone module
    - `games/spirit-board/phone.ts` with `PhoneParts` and `mountSpiritBoardPhone` as in the design section "phone-view.ts (pure) and phone.ts": one `{ k: "sync" }` per `joined` and one after `"connected"` follows `"screen-away"`; every other event through `nextPhoneView`; `rebuild` stops every running input before rendering; the Role_View with one block per held Role in `ROLES` order (name, the design's sentence, and `mountTiltInput` / clue list / `mountShakeInput` / `mountTapInput` as a "♥" heart button); clue texts by `textContent`, Fake_Clues with the flicker class; `signal` → `parts.signal()`; `pulse` → the pulse class for 250 ms; the Watcher_View, the Waiting_View and the End_View with "won" or "lost" and the name; the `<style>` from `look.ts`
    - `games/spirit-board/phone.test.ts` with fake `Document` / `Window` as in `clients/phone/demo-controller.test.ts`: Roles in order with name, sentence and part, and nothing of other Roles (10.2); the same Roles twice leave one `deviceorientation` and one `devicemotion` listener (10.9, 11.8); one `sync` per `joined` and one after screen back (11.1, 11.9); a Medium_Signal calls `parts.signal` once and never `vibrate` (10.3); a Beat_Cue toggles the pulse class and plays nothing (10.4); a new Clue_Set replaces the old one and only Fake_Clues have the flicker class (6.4, 10.10); Watcher, End and Waiting views hold no input (10.5, 10.6, 10.7)
    - _Requirements: 6.4, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10, 11.1, 11.8, 11.9_

  - [x] 11.5 Add the Game_Phone Page_Entry
    - `clients/phone/spirit-board.ts`: `startPhoneShell({ doc, win, createGame: mountSpiritBoardPhone })`; no Demo_Controller, no Role name
    - `clients/spirit-board/phone/index.html`: add `<script type="module" src="/phone/spirit-board.ts">` (if 1.1 did not already); root path, not a relative path such as `./spirit-board.ts` (see 65a0a85)
    - `tests/imports.test.ts`: `clients/phone/spirit-board.ts` imports no `main.ts` and no `demo-controller.ts` (1.8)
    - `npm run build` succeeds
    - _Requirements: 1.8, 1.9, 14.2, 14.10_

- [x] 12. Checkpoint - playable game pages
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 13. Manual check - playable Round (needs the user; nothing is coded in this task)
  - First run `npx tsc --noEmit` and `npx vitest --run`; both must pass.
  - The user starts the Server (`npm run dev:server`) and the Vite dev server (`npm run dev`) in their own terminals, shares the Vite port through the cloudflared tunnel (`cloudflared tunnel --url http://localhost:5173`), and opens `<tunnel>/spirit-board/` on a laptop as the Screen. Solo play does not work yet: use 2 phones with "share roles", or 4 phones.
  - Checklist:
    1. The Screen is dark, shows the task text, the room code and a QR code; the QR code opens `/spirit-board/phone/?room=…`.
    2. Each phone does the "Touch to start" tap, joins, and shows "Waiting for the host to start".
    3. Start: each phone shows only its own Roles with the sentence and its part; the Screen shows no Role.
    4. The Guide's tilt moves the Pointer smoothly; the Drift is felt and can be fought; holding 2 s on a lit letter locks it and fills a blank.
    5. The Seer sees one clue that matches the next letter; sometimes a second, flickering clue appears.
    6. The Medium's phone alone flashes and beeps; a shake then lights the dim letters for about 5 s.
    7. The Keeper's heart pulses each second with no sound or vibration; taps keep the Candle from shrinking faster.
    8. Spelling the name shows "won" and the name on the Screen and every phone; letting the Candle die shows "lost"; "Play again" brings every phone back to "Waiting".
    9. `/` and `/phone/` still run the kit demo.
  - Stop here and wait for the user's results. The play test passed; the fixes it led to are in group 14.

- [x] 14. Fixes from the play test (role pairs and the Seer's letter number)
  - [x] 14.1 Change the dealing to the new Role_Pairs
    - `games/spirit-board/rules.ts` `dealRoles`: change the two "share" rows of the seat table as in the design section "rules.ts (pure)": with 2 humans, shuffle them; the first holds Guide + Seer and the second holds Medium + Keeper; with 3 humans, shuffle them; the first holds Medium + Keeper, the second the Guide and the third the Seer (no draw of a pair: Medium and Keeper always stay together); every other row (1 human, the "fill" rows, 4–8 humans) stays as it is
    - `rules.test.ts` examples, for several seeds: 2 humans in "share" give one human Guide + Seer and the other Medium + Keeper; 3 humans in "share" give Medium + Keeper to one human and Guide and Seer to the other two (3.4); Guide and Seer differ except with 1 human, or 2 humans in "share" (3.13)
    - Update the Property 1 test in `rules.test.ts` (generators and assertions follow the new seat table and 3.13)
    - Update every other test in the repo that assumed the old pairs (`round-host.test.ts`, `screen.test.ts`, the files in `tests/`, and any other file a grep for `share` finds), so that `tsc --noEmit` and `vitest --run` pass after this task
    - This task is not optional: it changes the Property 1 test of task 7.2
    - **Property 1: Dealing follows the seat table**
    - **Validates: Requirements 3.4, 3.9, 3.13**
    - _Requirements: 3.4, 3.9, 3.13_

  - [x] 14.2 Add letterNumber to the Rules
    - `games/spirit-board/rules.ts`: the `LetterNumber` type and `letterNumber(s)`, which returns `{ n: s.spelled.length + 1, m: s.name.length }`, as in the design section "rules.ts (pure)"; no new field in the Round_State or the `Report`
    - `rules.test.ts` examples, each with the criterion number in its title: for a 5-letter name `letterNumber` is `{ n: 1, m: 5 }` at the start, `{ n: 2, m: 5 }` after the first correct Lock and `{ n: 5, m: 5 }` after the fourth (6.12); `n` stays the same after a wrong Lock (6.12); `m` equals the name length and `4 ≤ m ≤ 6` for every name in `NAME_LIST` (6.12)
    - _Requirements: 6.12_

  - [ ]* 14.3 Add property test for the letter number
    - Test in `games/spirit-board/rules.test.ts`, with Round_States and call sequences from `test-arbitraries.ts`
    - **Property 22: The Letter_Number follows the Spelled_Letters**
    - **Validates: Requirements 6.12**

  - [x] 14.4 Add the Letter_Number to the Seer's messages and make the Round_Host send it
    - `games/spirit-board/wire.ts`, as in the design section "wire.ts (pure)": the `roles` message gets optional `c`, `n` and `m` (all three together, only for a Seer) and the `clues` message gets `n` and `m`; `rolesMsg(r, seer?: { clues, ln })` and `cluesMsg(clues, ln)`; `parseHostMsg` accepts a `roles` message with exactly the keys `k, r` or exactly `k, r, c, n, m` (the second only when `r` holds "seer") and a `clues` message with exactly `k, c, n, m`, where `n` and `m` are whole numbers with `4 ≤ m ≤ 6` and `1 ≤ n ≤ m`; anything else gives null
    - `wire.test.ts` cases: a valid Seer roles message and a valid clues message parse (6.3, 6.12); a clues message without `n` or without `m`, with `n` > `m`, `n` 0, `m` 3 or 7, or a fractional value gives null; `c`, `n` and `m` on a roles message without "seer" in `r` give null; a Seer roles message without `c`, `n` or `m` gives null; an extra field gives null (10.11)
    - `round-host.ts`: send the Letter_Number (`letterNumber(state)`, built from the same Round_State as the Clue_Set) in the Seer's first roles message at the deal, in each `cluesChanged` message and in the State_Request reply for a Seer, and nowhere else
    - Update every caller and every existing test that builds or reads a Seer message, so that `tsc --noEmit` and `vitest --run` pass after this task: `phone-view.test.ts`, `phone.test.ts`, `round-host.test.ts`, `phantom-bot.test.ts` if it builds one, and the files in `tests/`; `phone-view.ts` and `phone.ts` ignore `n` and `m` until tasks 14.5 and 14.7; the optional property test of task 9.2 (not yet done) uses the new shapes when it is done
    - `round-host.test.ts`: the Letter_Number goes only to the Seer's holder, never in a broadcast or to another Player (6.14); the first roles message carries n = 1 and m = the name length (6.13); after a correct Lock the `clues` message carries n + 1 with the new Clue_Set, and after a wrong Lock the Letter_Number stays the same (6.12); the State_Request reply for the Seer carries the current Letter_Number (11.2)
    - _Requirements: 6.3, 6.12, 6.13, 6.14, 10.11, 11.2_

  - [x] 14.5 Add the Seer state and the blink decision to the phone view reducer
    - `games/spirit-board/phone-view.ts`, as in the design section "phone-view.ts (pure) and phone.ts": `SeerSet`, the shown Clue_Set (`seer`) in the Role_View, `clueSetsDiffer`, and `blink` in `PhoneStep` (replacing the earlier flag for a changed Clue_Set, if the reducer has one), with the table rows for `joined`, `roles` and `clues`; the Letter_Number and the Clue_Set come from the message
    - `phone-view.test.ts` examples: the first Clue_Set after the Roles arrive blinks (6.15); a Clue_Set with the same clue texts but another `n` blinks (6.15); a changed list (length, text, Fake mark or order) blinks (6.15); the identical Clue_Set again, as a repeated `clues` or as a `roles` reply to a State_Request, returns the same view with `blink` and `rebuild` false (6.17, 10.9); after `joined` the next Clue_Set blinks again (6.15); a Clue_Set replaces the shown one and keeps no earlier Clue (10.10); `clues` in a view without the Seer Role is ignored (10.11)
    - Update the existing reducer tests to the new `PhoneStep` shape
    - _Requirements: 6.15, 6.17, 10.9, 10.10, 10.11_

  - [ ]* 14.6 Add property test for the blink decision
    - Test in `games/spirit-board/phone-view.test.ts`, with shown and received Clue_Sets (including the same texts with another `n`, `m`, Fake mark or order) and event sequences generated inline or from `test-arbitraries.ts`
    - **Property 23: A Clue_Blink starts exactly when the Clue_Set differs**
    - **Validates: Requirements 6.15, 6.17, 6.18**

  - [x] 14.7 Show "Letter N of M" and the Clue_Blink on the phone
    - `games/spirit-board/constants.ts`: add `CLUE_BLINK_MS = 600`
    - `games/spirit-board/phone.ts`: in the Seer's block, a Letter_Line element above the Clue list with `textContent` "Letter N of M" from the shown Clue_Set's `n` and `m`; replace the line and the Clue items in place for each Clue_Set (no earlier Clue kept); when the reducer says `blink`, start one Clue_Blink: cancel a running blink timer, remove the blink class from the Clue list, force a reflow, add the class again and set a timer for `CLUE_BLINK_MS` that removes it; a repeat that does not blink leaves a running blink unchanged; a phone without the Seer Role shows no Letter_Line
    - `games/spirit-board/look.ts`: the blink CSS, built from `CLUE_BLINK_MS`: a class on the whole Clue list only, `filter: brightness(1)` → `brightness(1.8)` → `brightness(1)` once; a class and an effect different from the Fake_Tell flicker class on single Fake_Clue items
    - `phone.test.ts` with the fake `Document` and a fake timer: the Letter_Line text for given n and m, above the Clue items (6.4); a Clue_Set with the same texts and another `n` sets the blink class on the Clue list and changes the Letter_Line text (6.15); the class is removed after `CLUE_BLINK_MS` (6.16); a second differing Clue_Set during the blink restarts the timer (6.16); an identical repeat sets no class and leaves a running blink and its timer unchanged (6.17); the Fake_Tell class stays on Fake_Clue items only and the blink adds or removes none (6.16); a new Clue_Set replaces every item (10.10); no Letter_Line for a phone without the Seer Role (10.2)
    - _Requirements: 6.4, 6.15, 6.16, 6.17, 10.2, 10.10_

- [x] 15. Checkpoint - fixes from the play test
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 16. Solo mode and game tests
  - [x] 16.1 Add the Phantom_Names
    - `games/spirit-board/phantom-names.ts` with `phantomNames(list, count)` as in the design section "phantom-names.ts (pure)"
    - `games/spirit-board/phantom-names.test.ts` examples: an empty list gives "Phantom 1", "Phantom 2"; "phantom 1" taken in lower case gives "Phantom 2"; "Phantom 2" taken gives "Phantom 1", "Phantom 3"
    - _Requirements: 12.1_

  - [ ]* 16.2 Add property test for the Phantom_Names
    - Test in `games/spirit-board/phantom-names.test.ts`, name lists generated inline
    - **Property 20: Phantom_Names are the lowest free numbers**
    - **Validates: Requirements 12.1**

  - [x] 16.3 Add the Phantom_Bot
    - `games/spirit-board/phantom-bot.ts` with `BotState`, `NEW_BOT`, `botReceive`, `botDue`, `createBotDriver` as in the design section "phantom-bot.ts (pure)", with `BOT_MEDIUM` and `BOT_KEEPER` from `constants.ts`; the driver reads each new entry of `privates` once, takes two `random()` values per entry, and calls `shake()` or `tap()` per due act; it never sends a State_Request
    - `games/spirit-board/phantom-bot.test.ts`: a `signal` while holding Medium gives one shake 300–1500 ms later, or none on a miss draw (12.4); a `beat` while holding Keeper gives one tap 30–150 ms later, or none on a miss draw (12.5); a `signal` without Medium and a `beat` without Keeper give nothing (12.8); a `phase` message clears pending acts; the same times and random values give the same acts (12.6); the driver reads each private once and sends no `{ k: "sync" }` (12.9)
    - _Requirements: 12.4, 12.5, 12.6, 12.8, 12.9_

  - [ ]* 16.4 Add property test for the Phantom_Bot
    - Add received-payload sequence generators to `games/spirit-board/test-arbitraries.ts`; test in `games/spirit-board/phantom-bot.test.ts`
    - **Property 19: Phantom_Bots answer only signals and Beats, in time**
    - **Validates: Requirements 12.4, 12.5, 12.6, 12.8**

  - [x] 16.5 Add Phantom seats to the Round_Host and the Game_Screen
    - `round-host.ts`: `newPhantom` in `RoundHostDeps` and `PhantomSeat`; the set of own Phantom ids for the page, excluded from `humans()`; `start` with `phantomsNeeded > 0` creates that many Phantoms named by `phantomNames(link.players, need)`, calls `join(room.code, name)`, and returns `"waiting"`; while Waiting each tick deals once every Phantom shows `"connected"` (from the Start press snapshot, Requirement 3.12), or after 5000 ms kicks the joined ones, closes all, sets `joinFailed` and stays in Lobby; Start while Waiting is ignored; a rejected join counts as not joined; on deal one bot driver per own Phantom, polled each tick; `playAgain` kicks and closes every own Phantom of the Round, connected or dropped
    - `screen.ts`: pass `() => new Phantom({ url: parts.wsUrl })` (from `kit/phantoms/phantom.ts`), and show "The Phantoms could not join. Press Start to try again." while `joinFailed`
    - `round-host.test.ts` with fake Phantom seats: 1 human with "share" creates 2 Phantoms with distinct names and deals only after both are connected (2.3, 12.1); 3 humans with "fill" creates 1 Phantom; Start while Waiting creates nothing (2.8, 12.7); join timeout and a rejected join after the full 5000 ms (12.2); Play again kicks connected and dropped own Phantoms (9.7); a Player list holding own Phantoms counts only humans (2.2)
    - _Requirements: 2.2, 2.3, 2.5, 2.8, 3.5, 3.12, 9.7, 12.1, 12.2, 12.3, 12.7, 12.9_

  - [x] 16.6 Add the game test driver and the win test
    - `tests/helpers/spirit-board-driver.ts` as in the design section "Game test driver": `startTestServer()`, a real `createScreenLink` for the Round_Host, a `ManualClock` and a manual scheduler for the Round_Host, seeded `random` for the Round_Host and the bot drivers, `advance(ms)` in 20 ms lock steps (move the clock, run the tick, poll the bots, await a 1 ms real timer), and a tilt helper that waits until `host.view.state.tilt` equals the new value
    - `tests/spirit-board-win.test.ts`: test code creates 4 Phantoms (from `kit/phantoms/phantom.ts`) that join before Start; press Start ("share", 4 humans, 1 Role each); bot drivers for the Medium and the Keeper; steering code for the Guide that reads `host.view.state` and tilts toward the Next_Letter (waiting for the Dark_Letters to be lit when needed) at most every 200 ms of Screen time. Passes only if the Phase becomes Won, `spelled` equals the name, every Phantom received the won result, the Seer received one Clue_Set with exactly one Real_Clue for each Next_Letter, and no other Phantom received a Clue; fixed seeds; under 30000 ms real time
    - _Requirements: 13.4, 13.7, 13.8, 13.9_

  - [x] 16.7 Add the lose test
    - `tests/spirit-board-lose.test.ts` with the driver: 4 Phantoms as in 16.6; the Keeper's Phantom sends no tap and the Guide's Phantom sends no tilt; the fixed seed keeps the Drift from completing the name (assert it in the test). Passes only if the Phase becomes Lost, every Phantom received the lost result, and `beats.missed` equals the number of Beat_Windows that ended before the Lost; under 30000 ms real time
    - _Requirements: 13.5, 13.7, 13.9_

  - [x] 16.8 Add the rejoin test
    - `tests/spirit-board-rejoin.test.ts` with the driver: 4 Phantoms as in 16.6; while Playing, the Seer's Phantom calls `goOffline()` until the Player list shows it dropped, then `goOnline()` within the Grace_Period; after it is joined again, test code sends one `{ k: "sync" }` through it. Passes only if the Phase stayed Playing through the drop, the Player_Id is unchanged, and within 2000 ms the Seer's Phantom received a private message listing the Seer Role and a Clue_Set equal to the Round_Host's current Clue_Set; under 30000 ms real time
    - _Requirements: 11.2, 11.5, 13.6, 13.7, 13.9_

- [x] 17. Checkpoint - solo mode and game tests
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can try solo play with one phone at `/spirit-board/` (as in task 13) before the next group.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 18. Game spec file and file checks
  - [x] 18.1 Add the Game_Spec_File
    - `games/spirit-board/game.yaml` as in the design section "game.yaml": the nine top-level keys at column 1, each once; `id: spirit-board`; `title: Spirit Board`; `players` 1 to 8 and 4 Roles; `roles` guide, seer, medium, keeper; `inputs`, `outputs`, `screens`, `win` and `lose` with the contents of Requirement 14.8; no checker
    - _Requirements: 14.4, 14.8_

  - [x] 18.2 Add the text checks for the game files
    - `tests/spirit-board-files.test.ts` (uses `node:fs`, reuses `maskSource` from `tests/imports.test.ts`): page titles contain "Spirit Board" for the game pages and not for the kit demo pages (1.4); game page backgrounds have relative luminance ≤ 0.05 and no `<link rel="stylesheet">` (1.7); the banned words of Requirement 13.2 are absent, comments excluded, from every pure file of the design's file layout (13.2); no Role name as a whole word in `clients/` and `server/` (14.3); `game.yaml` keys as column-1 lines, `id`, `title` and the contents of 14.8, with no YAML parser (14.4, 14.8); no name from `.kiro/trademarks.txt`, case-insensitive, in the Game_Folder, `game.yaml` and the two game pages (14.5); no top-level `phantoms/` folder and every Phantom import uses `kit/phantoms/phantom.ts` (14.9)
    - _Requirements: 1.4, 1.7, 13.2, 14.3, 14.4, 14.5, 14.8, 14.9_

- [x] 19. Checkpoint - game spec file and file checks
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 20. Polish: feedback, sounds, ghost and jump scare
  - [x] 20.1 Add the wrong-Lock, Candle_Flicker and jump scare timers to the screen feedback
    - `screen-fx.ts`: `fxFrame` now handles a wrong Lock (red flash for `WRONG_FLASH_MS`, one Candle_Flicker, the `"wrong"` sound), any `offBeat` or `missed` (one Candle_Flicker of `CANDLE_FLICKER_MS`, no sound, a new one restarts it), and `ended: "lost"` (`scareUntil = now + JUMP_SCARE_MS`, the `"scare"` sound, the other feedback of that report dropped), as in the design section "screen-fx.ts (pure)"
    - Cost_Text: add `COST_TEXT_MS = 1200` to `constants.ts` and, in `screen-fx.ts`, `costTextOf(report)` and `Fx.costText`, as in the design section "screen-fx.ts (pure)": one text per report with the total of all its costs, `"−" + whole seconds + " s"` with the real minus sign (a wrong Lock gives "−10 s"; each `offBeat` and each `missed` adds 1 s; for example "−2 s" for two Missed_Beats); shown together with the Candle_Flicker for `COST_TEXT_MS`; a new one replaces a shown one and restarts the time; none, and a shown one cleared, when the report has `ended: "lost"`; never from `offFlash`, `signal`, `beat` or `cluesChanged`
    - `screen-fx.test.ts`: wrong-Lock feedback once (5.13); one flicker for several misses and no sound (8.15); the scare starts in the frame of the Lost report and lasts 2000 ms, then `playAgainShown` is true (9.5, 9.10); a Lost report with a wrong Lock shows only the scare
    - `screen-fx.test.ts` Cost_Text cases: "−1 s" for one Missed_Beat, "−2 s" for two, "−10 s" for a wrong Lock, "−11 s" for a wrong Lock with one miss in the same report (8.17); a second Cost_Text replaces the first and restarts the 1200 ms, and it expires at `until` (8.18); none for a Lost report, which also clears a shown one (8.15, 5.13); none for an Off_Flash_Shake (7.13)
    - _Requirements: 5.13, 7.13, 8.15, 8.17, 8.18, 9.5, 9.10_

  - [ ]* 20.2 Add property test for hidden Medium_Signals on the Screen
    - Test in `games/spirit-board/screen-fx.test.ts`
    - **Property 21: Screen feedback does not show Medium_Signals**
    - **Validates: Requirements 7.11, 7.12**

  - [ ]* 20.3 Add property test for the Cost_Text
    - Test in `games/spirit-board/screen-fx.test.ts`, with Reports generated inline (every mix of `wrongLock`, `offBeat`, `missed`, `offFlash`, `signal`, `beat`, `cluesChanged` and `ended`)
    - **Property 24: Cost_Text matches the report**
    - **Validates: Requirements 5.13, 8.15, 8.17, 8.19**

  - [x] 20.4 Add the Screen sounds and draw the wrong flash and Candle_Flicker
    - `games/spirit-board/screen-sounds.ts` with `HEART_SOUND`, `WRONG_SOUND`, `SCARE_SOUNDS` as kit `SoundSpec` data (design table)
    - `screen.ts`: play each sound of `fxFrame` with `audio.play(spec)` only when `audio.isRunning()`, in a `try`; `board-draw.ts`: the locked Letter_Field drawn red while the wrong flash runs, and the Candle flame brightness changed while the Candle_Flicker runs, keeping the Candle length
    - `board-draw.ts`: draw `fx.costText.text` near the Candle while `now < costText.until`, and not during the jump scare, as in the design section "screen, board-draw, look, screen-sounds"
    - Tests: a sound is skipped when `isRunning()` is false and a throwing `play` does not stop drawing (2.11, 5.13); the heart sound plays once per pulse (8.12); no sound for flicker-only frames (8.15)
    - Fake-context test: the Cost_Text is drawn only while it is shown, is gone after `until`, and is not drawn during the jump scare (8.17, 8.18)
    - _Requirements: 2.11, 5.13, 8.12, 8.15, 8.17, 8.18_

  - [x] 20.5 Add the ghost reveal on Won
    - `board-draw.ts`: a ghost figure appearing over the Board together with every letter of the Ghost_Name, kept while the Phase is Won
    - `screen-fx.ts`: add `WON_TEXT_PREFIX = "You found the spirit: "`, `LOST_TEXT = "The candle died"` and `endText(phase, name, fx, now)` as in the design section "screen-fx.ts (pure)" (the Won text while Won; the Lost text only from `scareUntil` on; null otherwise); `board-draw.ts`: draw the `endText` line, when not null, as one centred line of text under the blanks row
    - A fake-context test: in Won the ghost, all name letters and the text "You found the spirit: NAME" (NAME = the Ghost_Name) are drawn on every frame; `endText` examples for all four Phases (9.4, 9.5)
    - _Requirements: 9.4_

  - [x] 20.6 Add the jump scare on Lost
    - `board-draw.ts` / `screen.ts`: a full-page canvas with the drawn pale face over the whole Game_Screen page while `now < scareUntil`, started in the same frame as the `"scare"` sound; after it, every letter of the Ghost_Name and the "Play again" button
    - After the scare ends while Lost, also draw the text "The candle died" (from `endText`), never during the scare
    - A fake-DOM test: the scare covers the page for 2000 ms and no "The candle died" text is drawn during it, then the name, "The candle died" and "Play again" show (9.5, 9.10)
    - _Requirements: 9.5, 9.10_

  - [x] 20.7 Do an art pass on the Board, Candle and phone views
    - `look.ts` and `board-draw.ts`: spirit board colours and lettering, a candle flame, the Fake_Tell flicker and heart pulse styling, within the existing requirements (dark background ≤ 0.05 luminance, Dark_Letters dim but readable, lit Dark_Letters look like normal letters, no Clue or Role on the Screen); no new behaviour
    - All tests still pass, including `tests/spirit-board-files.test.ts`
    - _Requirements: 1.7, 7.6, 10.4_

- [x] 21. Checkpoint - polish
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - Optional: the user can run the manual group review in `.kiro/steering/review-task-group.md` before the next group.

- [x] 22. Manual check - full game (needs the user; nothing is coded in this task)
  - First run `npx tsc --noEmit` and `npx vitest --run`; both must pass.
  - Set up as in task 13 with one iPhone and one Android phone, then go through the 7 points of the design section "Manual checklist" (solo with 1 phone and 2 Phantoms; "share roles" with 2 phones; lock and unlock mid-Round; win, lose with the jump scare, Play again).
  - Stop here and wait for the user's results. Any problem becomes a fix task agreed with the user.

- [x] 23. Final checkpoint
  - Run `npx tsc --noEmit` and `npx vitest --run` from the repository root: both exit with code 0 and no test of Requirements 13.3 to 13.6 is skipped or marked `todo` (Requirement 13.7).
  - Confirm that `.kiro/hooks/check.sh` reports no trademarked names from `.kiro/trademarks.txt`.
  - Ensure all tests pass, ask the user if questions arise.

- [x] 24. Move Spirit Board files into subfolders
  - `git mv` each file to the folder in the map at the top of this file, its `.test.ts` with it; fix every relative import and every repo path in `tests/`; no other code change
  - `kit/look/colour.ts`: the two red numbers move in from `constants.ts`, so it imports nothing; its maths tests go to `kit/look/colour.test.ts`, the Theme checks stay in `games/spirit-board/look/colour.test.ts`
  - `tests/imports.test.ts`: `kit/look` joins the kit folders the game may import, and `kit/look` imports nothing outside itself; `structure.md` shows the new tree
  - `npx tsc --noEmit`, `npx vitest --run` and `.kiro/hooks/check.sh` pass with the same test count as task 23 (1668), and both game pages still load and play
  - _Requirements: 14.1, 14.2, 14.6_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. They are the property tests that Requirement 13.3 does not ask for (Properties 2, 3, 5, 6, 7, 10, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23 and 24). Their parent groups still include example tests for the same code. Every test that Requirements 13.3 to 13.7 ask for is required: Properties 1 (3.9), 4 (4.4), 8 (6.6), 9 (6.7), 12 (8.10) and 13 (8.11, 8.14), the example titles of Requirement 13.3, and the `tests/` game tests 16.6 to 16.8.
- Task 1.1 is a stop point if any path check fails: the executor reports to the user and no other task starts.
- Tasks 13 and 22 are manual checks by the user. No task after them starts until the user has replied.
- Each task is one commit through the PostTaskExec hook, which commits only when `.kiro/hooks/check.sh` passes. Checkpoint and manual tasks change no files.
- `games/spirit-board/test-arbitraries.ts` is created in 5.4 and extended by later property tasks. All titles that Requirement 13.3 lists go in `games/spirit-board/rules.test.ts`, including the clue properties (5.4, 5.5).
- Hosting and deployment are out of scope.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["3.1", "3.2", "3.3"] },
    { "id": 2, "tasks": ["3.4", "3.5"] },
    { "id": 3, "tasks": ["5.1"] },
    { "id": 4, "tasks": ["5.2"] },
    { "id": 5, "tasks": ["5.3"] },
    { "id": 6, "tasks": ["5.4"] },
    { "id": 7, "tasks": ["5.5"] },
    { "id": 8, "tasks": ["7.1"] },
    { "id": 9, "tasks": ["7.2", "9.1"] },
    { "id": 10, "tasks": ["7.3"] },
    { "id": 11, "tasks": ["7.4"] },
    { "id": 12, "tasks": ["7.5"] },
    { "id": 13, "tasks": ["7.6"] },
    { "id": 14, "tasks": ["7.7"] },
    { "id": 15, "tasks": ["7.8"] },
    { "id": 16, "tasks": ["7.9"] },
    { "id": 17, "tasks": ["7.10"] },
    { "id": 18, "tasks": ["7.11"] },
    { "id": 19, "tasks": ["7.12"] },
    { "id": 20, "tasks": ["7.13"] },
    { "id": 21, "tasks": ["7.14"] },
    { "id": 22, "tasks": ["7.15"] },
    { "id": 23, "tasks": ["7.16"] },
    { "id": 24, "tasks": ["7.17", "9.5"] },
    { "id": 25, "tasks": ["7.18"] },
    { "id": 26, "tasks": ["7.19", "9.3", "9.7"] },
    { "id": 27, "tasks": ["9.4", "9.8"] },
    { "id": 28, "tasks": ["9.2"] },
    { "id": 29, "tasks": ["9.6"] },
    { "id": 30, "tasks": ["11.1"] },
    { "id": 31, "tasks": ["11.2", "11.4"] },
    { "id": 32, "tasks": ["11.3"] },
    { "id": 33, "tasks": ["11.5"] },
    { "id": 34, "tasks": ["14.1"] },
    { "id": 35, "tasks": ["14.2"] },
    { "id": 36, "tasks": ["14.3", "14.4"] },
    { "id": 37, "tasks": ["14.5"] },
    { "id": 38, "tasks": ["14.6", "14.7"] },
    { "id": 39, "tasks": ["16.1", "16.3"] },
    { "id": 40, "tasks": ["16.2", "16.4"] },
    { "id": 41, "tasks": ["16.5"] },
    { "id": 42, "tasks": ["16.6"] },
    { "id": 43, "tasks": ["16.7"] },
    { "id": 44, "tasks": ["16.8"] },
    { "id": 45, "tasks": ["18.1"] },
    { "id": 46, "tasks": ["18.2"] },
    { "id": 47, "tasks": ["20.1"] },
    { "id": 48, "tasks": ["20.2"] },
    { "id": 49, "tasks": ["20.3"] },
    { "id": 50, "tasks": ["20.4"] },
    { "id": 51, "tasks": ["20.5"] },
    { "id": 52, "tasks": ["20.6"] },
    { "id": 53, "tasks": ["20.7"] },
    { "id": 54, "tasks": ["24"] }
  ]
}
```
