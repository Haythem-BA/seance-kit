# Design Document: ghost-run-rules

## Overview

This design covers the pure rules of Ghost Run: the balance constants, a seeded course builder, wave timing and jump credit, the step function that moves a round forward, and the Phantom jump rule. Everything lives in `games/ghost-run/`. The rules have no DOM, timers, network calls or `Math.random`. Time and random draws come in as arguments, so a whole round can run in Node under Vitest.

The design follows three rules from the requirements:

- The state is a plain object. `step(state, dt, jumps)` returns a new state and never mutates its input.
- Jumps reach the rules only through `step`, as `{ ghost, time }` objects.
- Rules files use only the numeric literals 0, 1 and 2, so every other number comes from `constants.ts`.

## Architecture

```mermaid
flowchart LR
  C["constants.ts"]
  CO["rules/course.ts"]
  W["rules/wave.ts"]
  S["rules/step.ts"]
  P["rules/phantom.ts"]
  CO --> C
  W --> C
  W --> CO
  S --> C
  S --> CO
  S --> W
  P --> C
  P --> W
```

`phantom.ts` imports only types from `wave.ts`. It does not import `step.ts`, so the Phantom module has no path to the round state.

Step order inside `step`:

```mermaid
flowchart TD
  A["end = time + dt"] --> B["credit this call's jumps"]
  B --> C["resolve each open Wave with close at or before end, in index order"]
  C --> D["advance distance using the speed in force at the start of the step"]
  D --> E{"gap at or below 0?"}
  E -- yes --> L["outcome LOST, stop"]
  E -- no --> F["place Door if end at or after ROUND_S"]
  F --> G{"Door placed and distance at or after Door_Distance?"}
  G -- yes --> Z["outcome ESCAPED, stop"]
  G -- no --> N["return new state"]
```

This order satisfies Requirements 4 and 5. Jumps are credited before waves resolve, so a jump that lands in a Wave's window counts even when the same step resolves that Wave. The distance uses the speed from the start of the step, as Requirement 4.7 and 4.8 require. The Door is placed only after the Gap check, which keeps Requirement 5.2's "Gap greater than 0" true.

## Components and Interfaces

### constants.ts

Imports nothing. It exports the 18 values from Requirement 1.1 and three extra values for the seeded generator (see Decisions).

```ts
export const ROUND_S = 60;
export const OBSTACLE_COUNT = 20;
export const FIRST_OBSTACLE_S = 4;
export const GHOST_SPACING_S = 0.35;
export const JUMP_WINDOW_S = 0.3;
export const START_GAP_M = 10;
export const SNAG_GAP_M = -3;
export const CLEAN_PASS_GAP_M = 1;
export const SNAG_SLOW_S = 1;
export const SNAG_SPEED_FACTOR = 0.6;
export const DOOR_SHOW_S = 55;
export const MAX_GHOSTS = 4;
export const MIN_GHOSTS = 1;
export const BASE_SPEED_MPS = 8;
export const DOOR_LEAD_M = 15;
export const COURSE_JITTER_S = 0.25;
export const PHANTOM_ERROR_S = 0.4;
export const OBSTACLE_SPACING_S = 2.7;

// Seeded generator constants (extra, see Decisions)
export const RNG_MULTIPLIER = 1664525;
export const RNG_INCREMENT = 1013904223;
export const RNG_RANGE = 4294967296; // 2^32
```

### rules/course.ts

```ts
export type ObstacleType = "pin";
export type Obstacle = { readonly t0: number; readonly type: ObstacleType };
export type Course = readonly Obstacle[];
export type Rng = { next(): number }; // returns a value in [0, 1)

export function createRng(seed: number): Rng;
export function buildCourse(seed: number): Course; // throws RangeError if !Number.isInteger(seed)
```

`createRng` keeps its state in a closure, so each call starts from the seed on its own. The generator advances as:

```ts
state = (Math.imul(state, RNG_MULTIPLIER) + RNG_INCREMENT) >>> 0;
return state / RNG_RANGE;
```

`buildCourse` makes a fresh `createRng(seed)`, then draws one value per obstacle in index order:

```ts
const o = (rng.next() * 2 - 1) * COURSE_JITTER_S;   // -0.25 <= o < 0.25
t0 = FIRST_OBSTACLE_S + i * OBSTACLE_SPACING_S + o;
```

Because `next()` returns values below 1, every `t0` lies in [3.75, 55.55], which is inside [0, 60).

### rules/wave.ts

```ts
export type JumpEvent = { readonly ghost: number; readonly time: number };
export type JumpWindow = { readonly from: number; readonly to: number };
export type Credits = readonly (readonly boolean[])[]; // [obstacle][ghost]

export function ghostCount(seats: number): number;                  // clamp to MIN_GHOSTS..MAX_GHOSTS
export function arrivalTime(t0: number, k: number): number;         // t0 + k * GHOST_SPACING_S
export function jumpWindow(t0: number, k: number): JumpWindow;      // [arrival - JUMP_WINDOW_S, arrival + JUMP_WINDOW_S]
export function closeTime(t0: number, count: number): number;       // t0 + (count - 1) * GHOST_SPACING_S + JUMP_WINDOW_S
export function creditJump(
  credits: Credits,
  course: Course,
  count: number,
  openFrom: number,   // obstacles with index below this are resolved and cannot be credited
  jump: JumpEvent,
): Credits;
```

`creditJump` ignores the jump when the ghost index is not an integer in 0..count − 1. Otherwise it searches the obstacles from `openFrom` upward for the first window that contains `jump.time`. Windows for one ghost are 2.7 s apart and 0.6 s wide, so at most one window can match. If that ghost already has a credit for that obstacle, the function returns `credits` unchanged. Otherwise it returns a new grid with one row copied and one cell set to `true`.

Waves resolve in index order because the close times increase with the index. Since obstacles below `resolved` are all closed, `openFrom` is enough to track which waves are still open.

### rules/step.ts

```ts
export type RoundResult = {
  readonly outcome: "ESCAPED" | "LOST";
  readonly distance: number;
  readonly cleanWaves: number;
  readonly snags: number;
};

export type RoundState = {
  readonly time: number;                 // round seconds, starts at 0
  readonly gap: number;                  // metres, starts at START_GAP_M
  readonly distance: number;             // Front_Ghost metres
  readonly ghostCount: number;
  readonly course: Course;
  readonly credits: Credits;
  readonly resolved: number;             // count of resolved Waves; Waves resolve in index order
  readonly slowUntil: number | null;     // end of the slow period, null when none
  readonly doorDistance: number | null;  // fixed when the Door is placed
  readonly doorVisible: boolean;         // time >= DOOR_SHOW_S, updated on each live step
  readonly snags: number;
  readonly cleanWaves: number;
  readonly endedAt: number | null;       // round time of the outcome
  readonly result: RoundResult | null;   // set when the round ends
};

export function newRound(seats: number, seed: number): RoundState;
export function step(state: RoundState, dt: number, jumps: readonly JumpEvent[]): RoundState;
```

`newRound` sets `time` to 0, `gap` to START_GAP_M, `distance` to 0, `ghostCount` to `ghostCount(seats)`, `course` to `buildCourse(seed)`, and every `credits` cell to `false`. The other fields start at 0, `null` or `false`.

`step` follows the order in the Architecture section:

```ts
export function step(state: RoundState, dt: number, jumps: readonly JumpEvent[]): RoundState {
  if (state.result !== null) return state;                        // Requirement 5.6

  const end = state.time + dt;
  const slowing = state.slowUntil !== null && state.time < state.slowUntil; // start of step

  let credits = state.credits;
  for (const jump of jumps) {
    credits = creditJump(credits, state.course, state.ghostCount, state.resolved, jump);
  }

  let gap = state.gap;
  let snags = state.snags;
  let clean = state.cleanWaves;
  let slowUntil = state.slowUntil;
  let resolved = state.resolved;
  while (resolved < state.course.length) {
    const close = closeTime(state.course[resolved].t0, state.ghostCount);
    if (close > end) break;
    let missed = 0;
    for (let k = 0; k < state.ghostCount; k += 1) {
      if (!credits[resolved][k]) missed += 1;
    }
    if (missed === 0) {
      clean += 1;
      gap += CLEAN_PASS_GAP_M;
    } else {
      snags += missed;
      gap += SNAG_GAP_M * missed;
      slowUntil = close + SNAG_SLOW_S;
    }
    resolved += 1;
  }

  const distance = state.distance + (slowing ? SNAG_SPEED_FACTOR : 1) * BASE_SPEED_MPS * dt;
  const live = {
    ...state, time: end, credits, gap, distance, resolved, snags,
    cleanWaves: clean, slowUntil, doorVisible: end >= DOOR_SHOW_S,
  };

  if (gap <= 0) {
    return { ...live, endedAt: end, result: { outcome: "LOST", distance, cleanWaves: clean, snags } };
  }

  let doorDistance = state.doorDistance;
  if (doorDistance === null && end >= ROUND_S) doorDistance = distance + DOOR_LEAD_M;

  if (doorDistance !== null && distance >= doorDistance) {
    return {
      ...live, doorDistance, endedAt: end,
      result: { outcome: "ESCAPED", distance, cleanWaves: clean, snags },
    };
  }
  return { ...live, doorDistance };
}
```

Requirement 5.3 maps to `doorVisible`. Requirement 5.6 maps to the first line of `step`, which returns the same object when `result` is set. Requirement 5.5 maps to `result`, which is attached when the round ends.

### rules/phantom.ts

```ts
import type { JumpEvent } from "./wave.ts";

export function phantomJumpTime(arrival: number, r: number, width?: number): number;
// width defaults to PHANTOM_ERROR_S; throws RangeError if width < 0
// returns arrival + width * (2 * r - 1)

export function phantomJump(t0: number, k: number, r: number, width?: number): JumpEvent;
// arrival = t0 + k * GHOST_SPACING_S (computed here, see Decisions)
// returns { ghost: k, time: phantomJumpTime(arrival, r, width) }
```

The Phantom module takes `r` as an argument and never calls a random source.

## Data Models

- **Obstacle**: `{ t0, type: "pin" }`. `t0` is a number in round seconds.
- **JumpEvent**: `{ ghost, time }`, defined in `wave.ts`. Phone jumps and Phantom jumps have the same shape.
- **Credits**: a read-only grid of `boolean`, indexed `[obstacle][ghost]`. `true` means that ghost has a Credited_Jump for that obstacle.
- **RoundState** and **RoundResult**: listed in `step.ts`. A RoundState is a new object for each live step and is never edited in place.

No state is stored outside a RoundState.

## Correctness Properties

### Property 1: The course depends only on a whole-number seed

**Validates: Requirements 2.3, 2.4, 2.6**

The same Seed always gives the same Course, even after another Seed was built. Different Seeds give different Courses. A Seed that is not an integer throws and gives no Course.
### Property 2: The course has a fixed shape

**Validates: Requirements 2.1, 2.2, 2.5**

A Course has exactly OBSTACLE_COUNT pins. The base time t0 of Obstacle i is within COURSE_JITTER_S of its nominal time and is at least 0 and below ROUND_S.
### Property 3: The ghost count stays from 1 to 4

**Validates: Requirements 3.1**

The wave module clamps the seats count to a Ghost_Count from MIN_GHOSTS to MAX_GHOSTS.
### Property 4: A jump is credited only inside its window, once

**Validates: Requirements 3.5, 3.6, 3.7**

A Jump_Event inside the closed Jump_Window of its ghost gives one Credited_Jump. A second jump in the same window, a jump outside every window and a jump for a ghost that does not exist are ignored.
### Property 5: A snag costs and a clean pass pays

**Validates: Requirements 4.2, 4.5, 4.6**

Each Snag adds SNAG_GAP_M to the Gap. A Wave with no Snag adds CLEAN_PASS_GAP_M and counts one clean wave. A Wave with a Snag adds no clean pass.
### Property 6: A finished round stays finished

**Validates: Requirements 5.1, 5.4, 5.6**

A Gap of 0 m or less ends the round as LOST. Reaching the Door with the Gap above 0 ends it as ESCAPED. After the end, `step` and jumps return a state equal to the input.
### Property 7: Phantom jumps stay inside the error width

**Validates: Requirements 6.1, 6.2**

A Phantom jump time is T plus W × (2 × r − 1), so it is at least T − W and below T + W. A negative width throws.
### Property 8: Rules code is pure and has no loose numbers

**Validates: Requirements 1.4, 1.6**

The Rules_Modules have no numeric literal other than 0, 1 and 2. They use no browser, timer or network name.

## Error Handling

- **Non-integer seed** (Requirement 2.6): `buildCourse` throws a `RangeError` when `Number.isInteger(seed)` is false. This covers 1.5, NaN, Infinity and strings. `newRound` passes the error through and returns no state.
- **Negative error width** (Requirement 6.2): `phantomJumpTime` throws a `RangeError` and returns no jump time. A width of 0 is allowed.
- **Jumps that match nothing** (Requirement 3.7): a jump outside every open window, or with a ghost index outside 0..count − 1, leaves `credits` unchanged and is not an error.
- **Repeated jump in one window** (Requirement 3.6): the second credit is ignored.
- **Round already ended** (Requirement 5.6): `step` returns its input object, so the state is deep-equal to the input, including `time`.
- **Seats count** (Requirement 3.1): `ghostCount` clamps any number it receives. It does not check that the value is an integer; the caller is expected to pass one.

## Testing Strategy

Property-based testing does not apply here. The requirements name fixed examples, recorded values and exact outcomes, so all tests are example-based Vitest tests. No new dependency is added. Run them with `vitest --run`.

- **`constants.test.ts`** (Requirements 1.2, 1.3, 1.5): imports each of the 18 names and checks `===` against the stated value. It reads the source of `constants.ts` and checks that no line starts with `import` or contains `require(`. This file is not in the list of sibling tests, but Requirement 1.3 needs it.
- **`course.test.ts`** (Requirement 2): for Seeds 1, 2 and 3, checks `|t0 − (4 + i × 2.7)| ≤ 0.25`. Checks that Seed 42 built, then Seed 7 built, then Seed 42 again gives equal Courses. Checks that Seeds 1 and 2 differ. Checks that `t0` stays in [0, 60) for Seeds 0, 1, 2 and 2147483647. Checks that 1.5, NaN, Infinity and "1" throw. Replaces `Math.random` with a throwing function for Seed 1.
- **`wave.test.ts`** (Requirement 3): `ghostCount(0) = 1`, `ghostCount(3) = 3`, `ghostCount(9) = 4`. `arrivalTime(4, 2) ≈ 4.7`. `jumpWindow(4, 1) ≈ [4.05, 4.65]`. `closeTime(4, 4) ≈ 5.35` and `closeTime(4, 1) ≈ 4.3`. Credits: a jump at 4.65 for ghost 1 is credited; 4.1 then 4.5 gives one credit; 4.7 for ghost 1 is ignored; a jump for ghost 2 when `count` is 2 is ignored. Also a jump in an obstacle below `openFrom` is ignored.
- **`step.test.ts`** (Requirements 4 and 5): one test per numbered example in Requirement 4 (Gap 10 with 2 snags becomes 4; with 1 clean wave becomes 11; with 1 snag becomes 7; slow period 12.0 to 13.0, extended to 13.5 by a snag at 12.5; distance 4 m at 8 m/s over 0.5 s; 2.4 m during slow). Requirement 5 tests: Gap 2 with one snag gives LOST at that step's time; Door at 45 m from distance 30 m and gap 4 at 60 s; `doorVisible` false at 54.99 and true at 55; distance 44.9 is not ESCAPED and 45.0 is; the `result` object shape; an ended state returns the same object for both `step` and jumps.
- **`phantom.test.ts`** (Requirement 6):
  - `phantomJumpTime(10, 0.75)` ≈ 10.2; `r = 0` gives 9.6; `r = 0.5` gives 10.0.
  - `phantomJumpTime(10, 0.9, 0.1)` ≈ 10.08; `phantomJumpTime(10, 0.9)` ≈ 10.32; width −0.1 throws.
  - `phantomJump(4, 2, 0.5)` gives `{ ghost: 2, time: 4.7 }`. The test also checks that `phantomJump` gives the same `time` as `wave.ts`'s `arrivalTime(4, 2)`, and that passing that event to `step` gives the same state as a phone jump with the same values.
  - Round tests (Requirements 6.4 to 6.6). Build `newRound(1, S)`. Create `createRng(S)` as a separate generator for the jump draws, and draw one `r` per obstacle in index order. Build `phantomJump(t0_i, 0, r_i)` for each obstacle. Then run `step` with `dt = 0.05`. Each step passes the jumps with `time ≤ state.time + dt`, using the same expression that `step` uses. Stop when `result` is set, or fail after 10000 steps. The test checks `outcome`. For width 0, the test checks `cleanWaves === 20` and `snags === 0`.
- **Optional source scans**: two tests can scan `games/ghost-run/rules/*.ts` excluding `*.test.ts`. One checks that no numeric literal other than 0, 1 and 2 appears outside comments and strings. The other checks that none of the DOM, timer and network identifiers from Requirement 1.6 appear as whole words. These are optional because a review can check the same rules.

## Decisions

- **Extra constants for the generator.** Rules files may use only the literals 0, 1 and 2. The generator needs its multiplier, increment and range, so `RNG_MULTIPLIER = 1664525`, `RNG_INCREMENT = 1013904223` and `RNG_RANGE = 4294967296` live in `constants.ts`. The range is 2^32, written as a number because `2 ** 32` is also a literal. The generator uses `Math.imul` and `>>> 0` for 32-bit arithmetic.
- **Phantom computes its own arrival.** Requirement 6 limits `phantom.ts` to types from `wave.ts` and `step.ts`, so it computes `t0 + k × GHOST_SPACING_S` locally. A test checks that this equals `arrivalTime` from `wave.ts`.
- **Step order.** The order is: add dt, credit jumps, resolve Waves, advance distance, check LOST, place the Door, check ESCAPED. This matches Requirements 4 and 5. One change from the first draft: the distance advances before the LOST check, so `Round_Result.distance` is the distance at the end of the step. Requirement 5.5 says "at the end", and each step advances the round by dt.
- **Jump credit uses the resolved count at the start of the step.** Jumps in a step are credited before that step's Waves resolve. Jumps for a Wave that is already resolved are ignored, because `creditJump` only looks at obstacles from `resolved` upward. A Wave resolved in an earlier step cannot take a late jump.
- **Each jump matches at most one obstacle.** For one ghost, the windows are 2.7 s apart and 0.6 s wide, so no two windows overlap. The jump event therefore needs no obstacle index.
- **Slow period check uses the start of the step.** `slowing` is `slowUntil !== null && time < slowUntil`, read from the state before the step. Every resolved Wave's close time is at or before the current time, so the slow period has already started when this check runs.
- **Slow period end.** A snag Wave sets `slowUntil` to its close time plus SNAG_SLOW_S. Waves resolve in close-time order, so this replaces the old end and never shortens it.
- **Waves due in one step all resolve.** If the Gap reaches 0 part-way through a step, the remaining Waves due in that step still resolve before the LOST check. Their snags and clean passes are counted in `Round_Result`.
- **Door visibility is a stored field.** `doorVisible` is recalculated on each live step, and an ended state keeps its last value.
- **Phantom round test location.** The round test is in `phantom.test.ts`, not `tests/`. It plays one ghost for one round with no lobby, screen or network, so it checks the rules module. The workspace rule for `tests/` covers whole games with Phantoms.
- **Seed choice for Requirements 6.4 and 6.5.** `S_WIN` and `S_LOSE` are not fixed in the requirements. The implementer tries seeds 1, 2, … and records the first seed that gives each outcome. The test then asserts the outcome. The rules are not changed to suit a seed.
- **Probability check for one ghost.** A Phantom misses with probability 0.25, because the jump offset is uniform over [−0.4, 0.4) and the window is ±0.3. Each Wave adds +1 to the Gap when clean, or −3 per snag. The Gap after 20 Waves is 10 + cleanWaves − 3 × snags = 30 − 4 × snags. The end Gap is at or below 0 only at 8 or more snags, and the binomial tail P(snags ≥ 8) for 20 trials at 0.25 is about 0.10. LOST can also happen earlier. For example, four snags in the first four Waves give 10 − 12 = −2. So the chance of LOST is above 0.10. Exact numbers are not needed, since the seed is found by search.
- **Only rules files get the literal scan.** The optional scan excludes `*.test.ts`, because tests may use other numbers.
- **`constants.test.ts` is added.** Requirements 1.2, 1.3 and 1.5 need a test file for `constants.ts`, and the sibling list does not include one.
- **No seat validation.** `ghostCount` clamps any number and does not check that the seats count is an integer.
