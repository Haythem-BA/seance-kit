# Requirements Document

## Introduction

Ghost Run is the second game of Séance Kit. This spec covers only its pure rules in `games/ghost-run/rules/` and its balance numbers in `games/ghost-run/constants.ts`. A round puts 1 to 4 ghosts in a row, one ghost per seat. Each ghost must jump over every obstacle in a course, one obstacle at a time. A ghost that misses a jump snags, and the gap to the pursuer shrinks. A round is won (ESCAPED) when the front ghost reaches the door, and lost (LOST) when the gap reaches zero.

The rules have no DOM, no timers and no network. Time and random numbers are passed in as arguments. The rules never read a phone. A jump reaches the rules as a jump event with a time for one ghost. A phone jump is the Flick_Value `v = [jump, modeCode]` from the ghost-run-flick spec. The screen turns each change in the Jump_Counter into jump events outside this spec.

Out of scope: canvas drawing, the screen and phone views, tilt, shake rescue, "Knot Dead Yet", the 75 s figure, and the wiring from Flick_Value to jump events.

## Glossary

- **Phone**: A player's controller device (lobby-sync glossary).
- **Screen**: The big shared display (lobby-sync glossary).
- **Phantom**: A fake phone that plays an empty seat (product glossary).
- **Flick_Value**: The number array `v = [jump, modeCode]` from the ghost-run-flick spec.
- **Jump_Counter**: The number of Jumps since the flick input started (ghost-run-flick glossary).
- **Jump_Event**: The rules input `{ ghost, time }`. `ghost` is the ghost index k, and `time` is the round time in seconds at which the jump happened.
- **Ghost**: One runner in the row. Ghost index k is its position in the row, and k = 0 is the Front_Ghost.
- **Ghost_Count**: The number of ghosts in a round. It equals the number of seats, clamped to MIN_GHOSTS..MAX_GHOSTS (1..4).
- **Seats_Count**: The integer number of seats passed to the wave module. Ghost_Count is derived from it.
- **Course**: The fixed list of Obstacles for a round, built from a Seed.
- **Obstacle**: One pin in the Course. It has a base time `t0` in round seconds and a type, which is always "pin".
- **Seed**: An integer that fixes the Course and the course jitter.
- **Arrival_Time**: For ghost k and an Obstacle at time t0, the time `t0 + k × GHOST_SPACING_S` at which that obstacle reaches that ghost.
- **Jump_Window**: For ghost k and an Obstacle, the closed interval from Arrival_Time minus JUMP_WINDOW_S to Arrival_Time plus JUMP_WINDOW_S.
- **Wave**: The set of Arrival_Times of one Obstacle across all ghosts. A Wave is resolved when the Jump_Window of its last ghost closes.
- **Credited_Jump**: A Jump_Event that falls inside the Jump_Window of its ghost for an Obstacle. Each ghost has at most one Credited_Jump per Obstacle.
- **Snag**: A ghost in a resolved Wave with no Credited_Jump. Each snagging ghost counts as one Snag.
- **Clean_Pass**: A resolved Wave in which every ghost has a Credited_Jump.
- **Slow_Period**: The SNAG_SLOW_S span after a Wave close, during which every ghost moves at SNAG_SPEED_FACTOR × BASE_SPEED_MPS. It starts at the close time of a Wave with at least one Snag.
- **Gap**: The distance in metres from the pursuer to the Front_Ghost. It starts at START_GAP_M.
- **Front_Ghost**: The ghost with index k = 0.
- **Distance**: The metres the Front_Ghost has run since the round started.
- **Door**: The exit placed DOOR_LEAD_M metres ahead of the Front_Ghost. It has a Door_Distance once placed.
- **Door_Distance**: The Distance at which the Door sits. It is fixed when the Door is placed.
- **Round_Time**: The elapsed round time in seconds. It starts at 0 and advances by `dt` in each step.
- **Step**: One call to the step function, which advances the round by `dt` seconds.
- **dt**: The length of one step in seconds.
- **Outcome**: The result of a round, either ESCAPED or LOST.
- **Round_State**: The rules state for one round: time, Gap, Distance, Ghost_Count, Course, slow end time, Door_Distance, Snags, Clean_Pass count and outcome. It holds a Round_Result once the round has ended.
- **Round_Result**: The result of a finished round, holding `outcome` (ESCAPED or LOST), `distance` (Front_Ghost metres), `cleanWaves` and `snags`.
- **Phantom_Error**: The offset in seconds added to a Phantom's Arrival_Time. It lies in the range −PHANTOM_ERROR_S to +PHANTOM_ERROR_S.
- **Rules_Module**: Any file in `games/ghost-run/rules/`.

## Requirements

### Requirement 1: Balance constants

**User Story:** As a designer, I want every balance number in one file, so that I can tune the game without searching the rules.

Module: `games/ghost-run/constants.ts` imports nothing. Every Rules_Module imports its balance numbers from `constants.ts` and from no other game, and uses no DOM, timer or network API.

#### Acceptance Criteria

1. THE constants module SHALL export these 18 numeric values: ROUND_S = 60, OBSTACLE_COUNT = 20, FIRST_OBSTACLE_S = 4, GHOST_SPACING_S = 0.35, JUMP_WINDOW_S = 0.3, START_GAP_M = 10, SNAG_GAP_M = −3, CLEAN_PASS_GAP_M = 1, SNAG_SLOW_S = 1, SNAG_SPEED_FACTOR = 0.6, DOOR_SHOW_S = 55, MAX_GHOSTS = 4, MIN_GHOSTS = 1, BASE_SPEED_MPS = 8, DOOR_LEAD_M = 15, COURSE_JITTER_S = 0.25, PHANTOM_ERROR_S = 0.4, and OBSTACLE_SPACING_S = 2.7.
2. THE constants module SHALL export each value in criterion 1 as a named export whose identifier is exactly the name shown there, with a JavaScript type of `number`. Example test: `typeof ROUND_S === "number"` and the import `{ ROUND_S }` succeeds.
3. WHEN a unit test compares each named export with the value stated in criterion 1 using strict equality (`===`), THE constants module SHALL match all 18 values. Example test: `ROUND_S === 60`, `SNAG_GAP_M === -3`, `OBSTACLE_SPACING_S === 2.7`.
4. WHEN a unit test scans every file in `games/ghost-run/rules/` for numeric literals, ignoring comments and string literals, THE Rules_Modules SHALL contain no numeric literal other than 0, 1 and 2. Example test: a rules file containing `const x = 4` fails the test, and `const x = 2` passes it.
5. THE constants module SHALL contain no import statement. Example test: the source of `constants.ts` has zero lines beginning with `import` or containing `require(`.
6. THE Rules_Modules SHALL reference none of the identifiers `document`, `window`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `fetch`, `WebSocket` and `XMLHttpRequest`. Example test: a scan of `games/ghost-run/rules/` for these identifiers as whole words finds no match.

### Requirement 2: Seeded course builder

**User Story:** As a player, I want the same seed to give the same course, so that a round can be replayed and tested exactly.

Module: `games/ghost-run/rules/course.ts` imports only `constants.ts`. It contains its own seeded pseudo-random generator and does not call `Math.random`.

#### Acceptance Criteria

1. WHEN the course builder receives a Seed, THE course builder SHALL return a Course containing exactly OBSTACLE_COUNT Obstacles, in index order 0 to OBSTACLE_COUNT − 1, where each Obstacle has type "pin" and a numeric base time t0. Test: call with Seed 1 while `Math.random` is replaced by a function that throws, then assert `course.length === 20` and every `type === "pin"`.
2. THE course builder SHALL set the base time t0 of Obstacle i, for i from 0 to OBSTACLE_COUNT − 1, to FIRST_OBSTACLE_S + i × OBSTACLE_SPACING_S + o_i, where o_i is a seeded offset with −COURSE_JITTER_S ≤ o_i ≤ +COURSE_JITTER_S. Test: for Seeds 1, 2 and 3, assert that for every i, `Math.abs(t0 − (4 + i × 2.7)) <= 0.25`, and that the nominal values used are 4 for i = 0 and 55.3 for i = 19.
3. WHEN the course builder receives the same Seed twice, THE course builder SHALL return two Courses that are deeply equal, with the same Obstacle count, order, types and base times compared by strict equality, and that stay equal even when a different Seed was built between the two calls. Test: build Seed 42, build Seed 7, build Seed 42 again; assert `toEqual` between the first and third Courses.
4. WHEN the course builder receives Seed 1 and Seed 2, THE course builder SHALL return two Courses that are not deeply equal, so that at least one Obstacle has a different base time. Test: build Seed 1 and Seed 2, assert `toEqual` is false and that at least one index has differing `t0`.
5. THE course builder SHALL return every Obstacle base time t0 with 0 ≤ t0 < ROUND_S. Test: for Seeds 0, 1, 2 and 2147483647, assert every `t0` is ≥ 0 and < 60.
6. IF the Seed is not an integer (including a fraction, NaN, Infinity, or a string), THEN THE course builder SHALL throw an error and return no Course. Test: call with 1.5, NaN, Infinity and "1", and assert each call throws.

### Requirement 3: Wave timing and jump windows

**User Story:** As a player, I want each ghost to have its own jump window on each obstacle, so that the ghosts at the back are timed after the ghosts at the front.

Module: `games/ghost-run/rules/wave.ts` imports only `constants.ts` and types from `rules/course.ts`. It uses no DOM, timer or network API.

#### Acceptance Criteria

1. WHEN the wave module receives a seats count S (an integer), THE wave module SHALL return a Ghost_Count equal to S clamped to MIN_GHOSTS through MAX_GHOSTS. Example: S = 0 gives 1, S = 3 gives 3, S = 9 gives 4.
2. THE wave module SHALL set the Arrival_Time of ghost k for an Obstacle at base time t0 to t0 + k × GHOST_SPACING_S, for k from 0 to Ghost_Count − 1. Example: t0 = 4, k = 2 gives 4.7.
3. THE wave module SHALL set the Jump_Window of ghost k for an Obstacle at base time t0 to the closed interval from Arrival_Time minus JUMP_WINDOW_S to Arrival_Time plus JUMP_WINDOW_S. Example: t0 = 4, k = 1 gives the window [4.05, 4.65].
4. THE wave module SHALL set the close time of a Wave whose Obstacle has base time t0 to t0 + (Ghost_Count − 1) × GHOST_SPACING_S + JUMP_WINDOW_S. Example: t0 = 4 with Ghost_Count = 4 gives 5.35, and with Ghost_Count = 1 gives 4.3.
5. WHEN a Jump_Event for ghost k has a time inside the Jump_Window of ghost k for an Obstacle in the Course, THE wave module SHALL record a Credited_Jump for ghost k for that Obstacle. A time exactly equal to a window edge counts as inside. Example: with t0 = 4 and a Jump_Event for ghost 1 at time 4.65, the wave module records a Credited_Jump for ghost 1 on that Obstacle.
6. WHEN a Jump_Event for ghost k falls inside the Jump_Window of ghost k for an Obstacle that already has a Credited_Jump for ghost k, THE wave module SHALL ignore that Jump_Event. Example: with t0 = 4 and ghost 1, Jump_Events at 4.1 and then 4.5 leave exactly one Credited_Jump for ghost 1.
7. IF a Jump_Event falls outside every Jump_Window of its ghost, or its ghost index k is outside 0 to Ghost_Count − 1, THEN THE wave module SHALL ignore that Jump_Event and record no Credited_Jump. Example: with t0 = 4, a Jump_Event for ghost 1 at time 4.7 is ignored, and a Jump_Event for ghost 2 when Ghost_Count = 2 is ignored.

### Requirement 4: Snag, clean pass and gap change

**User Story:** As a player, I want a missed jump to lose ground and a full clean wave to gain ground, so that the team has to jump together.

Module: `games/ghost-run/rules/step.ts` imports only `constants.ts`, `rules/course.ts`, `rules/wave.ts` and types from them. It uses no DOM, timer or network API.

#### Acceptance Criteria

1. WHEN the end time of a step (the round time after adding `dt`) is at or after the close time of a Wave that is not yet resolved, THE step function SHALL resolve that Wave in that step and SHALL count one Snag for each ghost that has no Credited_Jump for that Wave. (Example: a Wave closes at 10.3 s, the step runs from 10.0 s to 10.5 s, and ghosts 1 and 3 of 4 have no Credited_Jump. The Wave resolves in that step with 2 Snags.)
2. WHEN a Wave is resolved, THE step function SHALL add SNAG_GAP_M to the Gap once for each Snag in that Wave. (Example: the Gap is 10 m and a Wave has 2 Snags, so the Gap becomes 4 m.)
3. WHEN a Wave is resolved with at least one Snag, THE step function SHALL start a slow period at the close time of that Wave and end it SNAG_SLOW_S seconds later. (Example: the Wave closes at 12.0 s, so the slow period runs from 12.0 s to 13.0 s.)
4. WHEN a Wave with at least one Snag is resolved while a slow period is in effect, THE step function SHALL replace the end of that slow period with the close time of that Wave plus SNAG_SLOW_S. (Example: the slow period runs from 12.0 s to 13.0 s, and a Wave with a Snag closes at 12.5 s, so the slow period now ends at 13.5 s.)
5. WHEN a Wave is resolved with no Snag, THE step function SHALL add CLEAN_PASS_GAP_M to the Gap and count one clean wave. (Example: the Gap is 10 m, so it becomes 11 m and the clean wave count rises by 1.)
6. IF a Wave is resolved with at least one Snag, THEN THE step function SHALL add no CLEAN_PASS_GAP_M to the Gap for that Wave and SHALL count no clean wave for that Wave. (Example: the Gap is 10 m and a Wave has 1 Snag, so the Gap becomes 7 m and the clean wave count does not change.)
7. WHILE the slow period is not in effect at the start of a step, THE step function SHALL advance the Distance by BASE_SPEED_MPS × dt, where dt is the step length in seconds. (Example: BASE_SPEED_MPS is 8 and dt is 0.5 s, so the Distance advances by 4 m.)
8. WHILE the slow period is in effect at the start of a step, THE step function SHALL advance the Distance by SNAG_SPEED_FACTOR × BASE_SPEED_MPS × dt. (Example: SNAG_SPEED_FACTOR is 0.6, BASE_SPEED_MPS is 8 and dt is 0.5 s, so the Distance advances by 2.4 m.)

### Requirement 5: Win, lose and round result

**User Story:** As a player, I want the round to end with a clear escape or loss, so that I know whether the team won.

Module: `games/ghost-run/rules/step.ts` (the same module as Requirement 4). It imports nothing beyond the modules listed in Requirement 4.

#### Acceptance Criteria

1. WHEN a step leaves the Gap at 0 m or less, THE step function SHALL set the outcome to LOST, record that step's round time as the time of the outcome, and stop the round. (Example: Gap 2 m, one Snag adds −3 m, so Gap is −1 m and the outcome is LOST in that step.)
2. WHEN a step ends with round time at or after ROUND_S, Gap greater than 0 and no Door placed, THE step function SHALL place the Door at the Front_Ghost Distance plus DOOR_LEAD_M, and SHALL keep that Door_Distance unchanged for the rest of the round. (Example: Front_Ghost Distance 30 m and Gap 4 m at round time 60 s gives Door_Distance 45 m.)
3. THE step function SHALL report the Door as visible exactly when the round time is at least DOOR_SHOW_S, and as not visible when the round time is less than DOOR_SHOW_S. (Example: at round time 54.99 s the Door is not visible; at 55 s it is visible.)
4. WHEN a Door is placed, the Front_Ghost Distance is at least its Door_Distance, and the Gap is still greater than 0 after that step's Wave resolution, THE step function SHALL set the outcome to ESCAPED and stop the round. (Example: Door_Distance 45 m, Distance 44.9 m is not ESCAPED; a step that brings Distance to 45.0 m gives ESCAPED.)
5. WHEN the round ends, THE step function SHALL attach a Round_Result to the returned Round_State, holding `outcome` (ESCAPED or LOST), `distance` (Front_Ghost Distance in metres at the end), `cleanWaves` (number of Clean_Pass Waves) and `snags` (total Snag count). (Example: an ESCAPED round at 45 m with 3 Clean_Pass Waves and 2 Snags gives `{ outcome: "ESCAPED", distance: 45, cleanWaves: 3, snags: 2 }`.)
6. WHILE the round has ended, WHEN `step` or a Jump_Event is applied, THE step function SHALL return a Round_State deep-equal to the input Round_State, including its round time. (Example: a round ended at 47.2 s, then `step` with dt 0.5 and no jumps, returns a state with time 47.2 s.)

### Requirement 6: Phantom jump rule

**User Story:** As a player who is alone, I want Phantoms to fill the empty seats with human-like timing, so that a solo round can be played and can sometimes be lost.

Module: `games/ghost-run/rules/phantom.ts` imports only `constants.ts` and types from `rules/course.ts`, `rules/wave.ts` and `rules/step.ts`. It uses no DOM, timer or network API and no `Math.random`.

#### Acceptance Criteria

1. WHEN the Phantom module receives an Arrival_Time T and a random number r in [0, 1), THE Phantom module SHALL return the jump time T + W × (2 × r − 1), where W is PHANTOM_ERROR_S (0.4) when no width is given, so that the offset lies from −W (inclusive) to +W (exclusive). Unit test: with T = 10.0 and r = 0.75, the returned time equals 10.2 within 1e-9 s. With r = 0 it equals 9.6, and with r = 0.5 it equals 10.0.
2. WHEN the Phantom module receives an error width W, THE Phantom module SHALL use W in place of PHANTOM_ERROR_S in the formula and range of criterion 1, and W = 0 SHALL be allowed. IF W is negative, THEN THE Phantom module SHALL throw an error and return no jump time. Unit tests: with W = 0.1, T = 10.0 and r = 0.9, the returned time equals 10.08 within 1e-9 s. With no width, T = 10.0 and r = 0.9, it equals 10.32 within 1e-9 s. With W = −0.1 the call throws.
3. WHEN the Phantom module handles an Obstacle for a Phantom at ghost index k, THE Phantom module SHALL emit exactly one Jump_Event `{ ghost: k, time }`, where `time` is the jump time from criterion 1 and the event has the same shape as a phone jump, so that passing it to the step function gives the same state as passing an identical phone jump. Unit test: for an Obstacle at t0 = 4.0, a Phantom at ghost k = 2 and r = 0.5, the emitted event is `{ ghost: 2, time: 4.7 }` within 1e-9 s on `time`, and the step function returns the same state as for a phone jump `{ ghost: 2, time: 4.7 }`.
4. WHEN the test plays a round with one ghost whose only seat is a Phantom, using a fixed Seed S_WIN that the test records, the Course built from S_WIN, and the seeded generator in `course.ts` initialised with S_WIN for every r, THE test SHALL find the Round_Result outcome equal to ESCAPED. Unit test: the round runs `step` with a fixed dt until it returns a Round_Result, and the test asserts `outcome === "ESCAPED"`.
5. WHEN the test plays the same round as criterion 4 with a different fixed Seed S_LOSE that the test records, THE test SHALL find the Round_Result outcome equal to LOST. Unit test: the round runs `step` with the same fixed dt until it returns a Round_Result, and the test asserts `outcome === "LOST"`.
6. WHEN the test plays a round with one ghost whose Phantom has error width W = 0, THE test SHALL find `cleanWaves` equal to OBSTACLE_COUNT (20) and `snags` equal to 0 in the Round_Result. Unit test: with W = 0 every Phantom jump is at its Arrival_Time, which lies inside the closed Jump_Window, so each Wave is a Clean_Pass.

## Decisions

- The jump event is `{ ghost: number, time: number }`, with `time` in round seconds on the same clock as `state.time`.
- `state.time` is the elapsed round time in seconds, starts at 0, and `step(state, dt, jumps)` adds `dt` to it and returns a new state.
- `step` returns a new state object and never mutates its input.
- A jump passed to `step` is credited if its Wave is not yet resolved, and ignored otherwise.
- The Gap changes only through Wave resolution. The pursuer does not move the Gap between waves.
- Ghost distance advances by the speed in force at the start of each step, so a slow period that ends mid-step is applied from the next step.
- A Wave is resolved in the first step whose end time is at or after its close time. Its slow period starts at its close time, not at the step time.
- A Snag is counted per ghost per Wave, so a Wave with two snagging ghosts adds two Snags and two SNAG_GAP_M changes.
- The Door is placed at the first step with round time at or after ROUND_S and Gap > 0. Its Door_Distance is fixed at placement.
- The Door is reported visible from DOOR_SHOW_S. It has no Door_Distance before ROUND_S, so it cannot be reached before then.
- With 4 ghosts and these constants, the last Wave closes at most 56.9 s, before ROUND_S, so no Wave is still open when the Door is placed.
- The seeds for the Phantom tests are chosen during implementation. If a chosen seed does not give the stated outcome, change the seed, not the rules.
- Phantom tests use one ghost. With PHANTOM_ERROR_S = 0.4 and JUMP_WINDOW_S = 0.3, a Phantom lands in its Jump_Window about 75 percent of the time. With 4 Phantom ghosts, that is about 1 Snag per Wave, or about 3 m of Gap lost per Wave to Snags on average. Balance needs review before the game ships.
- Only 0, 1 and 2 are allowed as numeric literals in Rules_Modules, for index, unit and range arithmetic.
- The course's only obstacle type is "pin". The type field is kept so that other obstacle types can be added later.
- The course uses a seeded generator defined in `course.ts`, not `Math.random`, so that the same Seed gives the same course in Node and in the browser.
- `phantomJumpTime` takes the error width as an optional argument, so that the zero-error test can pass 0 without changing the constant.
- `Ghost_Count` comes from the seats count passed in as an argument. The rules never read the number of phones directly.
- The request names this game Ghost Run. Product steering names game 2 "The Possessed". The working title Ghost Run is used here; the name conflict is for the user to resolve.
