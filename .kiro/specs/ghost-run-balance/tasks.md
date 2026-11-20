# Implementation Plan: ghost-run-balance

## Overview

The plan has one build task, then a checkpoint. The build task checks the three `balance-*.md` files against `requirements.md` and fixes wording only. The checkpoint runs the existing type check and test suite.

No optional tasks are listed. The design has no Correctness Properties section, so no property-based tests are added. This spec changes no code, no constant and no rule.

## Tasks

- [x] 1. Check the balance records against the requirements
  - Check `balance-before.md`, `balance-search.md` and `balance-after.md` against `requirements.md`.
  - Fix wording only. No number, no table value, no row and no decision in those files may change.
  - If a file lacks a statement that a requirement asks for, add the wording only when it is a plain restatement of a number or setting already in that file.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 2. Checkpoint - Ensure all tests pass
  - Run `npx tsc --noEmit` from the workspace root. It must pass.
  - Run `npx vitest --run` from the workspace root. It must pass. Do not use watch mode.
  - Ensure all tests pass.
  - _Requirements: all requirements (1.1 to 3.5)_

## Notes

- Task 1 edits only the three `balance-*.md` files, and only their wording.
- Task 2 adds no test. It runs the existing type check and test suite.

## Decisions

- **One build task and one checkpoint.** No optional tasks and no property-based tests.
- **Task 1 is wording-only and changes no number.** No table value, row or decision in the balance files changes.
- **Wording edits are allowed.** `requirements.md` allows wording fixes in the three `balance-*.md` files, and nothing else.
- **The checkpoint runs the existing type check and test suite.** This spec adds no test.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] }
  ]
}
```
