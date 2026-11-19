# Implementation Plan: ghost-run-rules

## Overview

The plan builds the pure rules of Ghost Run in `games/ghost-run/` in six steps, one file plus its test per step. Step 1 adds the balance constants. Step 2 builds the seeded course. Step 3 builds the wave timing and jump credit. Step 4 builds the `step` function with the gap, distance, slow period, Door and round result. Step 5 builds the Phantom jump rule and the three round tests that use Phantoms. Step 6 is the final checkpoint.

The rules have no DOM, timers, network calls or `Math.random`. All tests are example-based Vitest tests. No property-based tests are used, because the requirements name fixed examples and recorded values. Each step depends on the steps before it, so the waves run one after another.

## Tasks

- [x] 1. Balance constants (constants.ts)
  - Create `games/ghost-run/constants.ts` with the 18 named values from Requirement 1.1, plus `RNG_MULTIPLIER`, `RNG_INCREMENT` and `RNG_RANGE` from the design's Decisions. The file imports nothing.
  - Create `games/ghost-run/constants.test.ts`. Check each name with `===` against its stated value, and check that the source has no line starting with `import` or containing `require(`.
  - _Requirements: 1.1, 1.2, 1.3, 1.5_

- [x] 2. Seeded course builder (rules/course.ts)
  - Create `games/ghost-run/rules/course.ts` with `createRng(seed)` (the closure generator using `Math.imul`, `>>> 0` and the constants) and `buildCourse(seed)`, which draws one offset per obstacle and throws a `RangeError` for a non-integer seed.
  - Create `games/ghost-run/rules/course.test.ts` covering Seeds 1, 2 and 3 offsets, equality for repeated seeds, Seeds 1 and 2 differing, the `t0` range for Seeds 0, 1, 2 and 2147483647, the throw for 1.5, NaN, Infinity and "1", and a run of Seed 1 with `Math.random` replaced by a throwing function.
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_

- [x] 3. Wave timing and jump credit (rules/wave.ts)
  - Create `games/ghost-run/rules/wave.ts` with `ghostCount`, `arrivalTime`, `jumpWindow`, `closeTime` and `creditJump`, using the types `JumpEvent`, `JumpWindow` and `Credits` from the design. A jump outside the open windows, or with an invalid ghost index, changes nothing.
  - Create `games/ghost-run/rules/wave.test.ts` with the examples from the design: clamping of the ghost count, arrival and window values, close times for 1 and 4 ghosts, a jump on a window edge, a repeated jump in one window, a jump for a ghost outside the count, and a jump in an obstacle below `openFrom`.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 4. Round step function (rules/step.ts)
  - Create `games/ghost-run/rules/step.ts` with the `RoundResult` and `RoundState` types, `newRound(seats, seed)` and `step(state, dt, jumps)`. Follow the step order in the design: credit jumps, resolve open Waves in index order, advance distance at the speed from the start of the step, check LOST, place the Door, check ESCAPED. Return the input object unchanged once a result is set.
  - Create `games/ghost-run/rules/step.test.ts` with one test per numbered example in Requirement 4 (gap changes, clean pass, slow period start and extension, distance at normal and slow speed) and per example in Requirement 5 (LOST, Door placement, Door visibility at 54.99 s and 55 s, ESCAPED at 44.9 m and 45.0 m, the `result` shape, and an ended round returning the same state).
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

- [x] 5. Phantom jump rule and round tests (rules/phantom.ts)
  - Create `games/ghost-run/rules/phantom.ts` with `phantomJumpTime(arrival, r, width?)`, which throws a `RangeError` for a negative width, and `phantomJump(t0, k, r, width?)`, which computes its arrival as `t0 + k × GHOST_SPACING_S` and returns `{ ghost: k, time }`. The file imports only the types and constants listed in Requirement 6.
  - Create `games/ghost-run/rules/phantom.test.ts` with the unit examples for Requirements 6.1 to 6.3. Include the check that `phantomJump` gives the same time as `arrivalTime` from `wave.ts`, and that a Phantom jump passed to `step` gives the same state as the matching phone jump.
  - In the same file, add the three round tests. Run `newRound(1, S)` with one ghost, draw one `r` per obstacle from `createRng(S)`, and step with `dt = 0.05`, passing jumps with `time ≤ state.time + dt`, until a result is set or 10000 steps have run.
    - Pick `S_WIN` and `S_LOSE` by trying seeds 1, 2, 3, ... The first seed that gives ESCAPED is `S_WIN`, and the first seed that gives LOST is `S_LOSE`. Record both seeds in a comment in the test file. Do not change the rules to suit a seed.
    - Width 0 round: check `cleanWaves === 20` and `snags === 0`.
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [x] 6. Checkpoint - Ghost Run rules complete
  - Run `npx tsc --noEmit` and `npx vitest --run`. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 1.1, 2.1, 3.1, 4.1, 5.1, 6.1_

## Notes

- None of the sub-tasks is optional. The round tests in task 5 are part of the required work.
- No property-based tests are used. The design says all tests are example-based.
- Each task references specific requirements for traceability.
- Game specs, canvas drawing and the flick-to-jump wiring are out of scope for this spec.
- Imports between relative modules use the `.ts` extension, as `tech.md` requires.

### Decisions

- The source-scan tests from the design (no literals other than 0, 1, 2 in rules files; no DOM words in rules files) are left out. The design marks them optional, and no step needs them. As a result, Requirements 1.4 and 1.6 have no automated check in this plan. A reviewer must check them by hand, or a scan task can be added later.
- `constants.test.ts` is included in task 1 because the design adds it and Requirements 1.2, 1.3 and 1.5 need it.
- The three round tests live in `phantom.test.ts`, as the design says, not in `tests/`.
- `S_WIN` and `S_LOSE` are found by trying seeds 1, 2, 3 in order, and the first match is used.
- `phantom.ts` computes arrival time itself, because Requirement 6 limits its imports. A test checks that this matches `arrivalTime`.
- Each step is its own wave. The files depend on each other in a chain, so no parallel work is possible.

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
