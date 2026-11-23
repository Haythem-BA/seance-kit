# Design Document: ghost-run-balance

## Overview

This design follows `requirements.md` in this folder. The spec changes no code, no constant and no rule. The constants in `games/ghost-run/constants.ts` keep their current values: START_GAP_M 10, SNAG_GAP_M -3 and CLEAN_PASS_GAP_M 1.

The spec writes three record files. This design says what each file holds and how its numbers were produced.

## Architecture

The three files are standalone Markdown records in `.kiro/specs/ghost-run-balance/`. `balance-before.md` is the starting point. `balance-search.md` holds the numbers that were tried. `balance-after.md` builds its options on those numbers. No file depends on game code at run time.

## Files

| File | Content | How it was produced |
|---|---|---|
| `balance-before.md` | The Balance_Report from the MCP tool `ghost_run_balance_report`, with seed 1 and 200 rounds. It has 12 rows: Ghost_Count 1 to 4, each with Skill perfect, good and casual. The values are copied as the tool returned them. | Run once through the MCP tool before any change. No value was edited. |
| `balance-search.md` | The numbers tried during the search, with the person or script behind each one. The settings were timingErrorMs 0, good miss 0.1, casual miss 0.25 and perfect miss 0. It also records the final numbers per Ghost_Count, or that a count was not tuned, and the 1000-round verification. It states that the in-memory START_GAP_M and SNAG_GAP_M were restored to 10 and -3 afterwards. | Kiro searched Ghost_Count 1 only, through the MCP tools `set_game_setting` and `ghost_run_simulate`, in about 38 simulate calls. A script that calls the same simulate code ran the wider grid and random search, about 2500 simulations. It also ran the search with START_GAP_M of 6 m or more, and verified the results at 1000 rounds. |
| `balance-after.md` | Three options for the next balance pass: a per-count table with a small start gap; a per-count table with a start gap of 6 m or more; and a rule change that makes the snag cost per wave instead of per missed ghost. The rule change is marked as untested. The file picks none of them. It states that no constant and no rule changed. | Written from the numbers in `balance-search.md`. The rule change option was not run. |

## Components and Interfaces

None. The spec adds no module, function, message type or screen. The MCP tools and the simulate code are existing parts that the records describe.

## Data Models

None. The records are Markdown tables of numbers. No file format or schema is added.

## Correctness Properties

### Property 1: Report copied exactly

**Validates: Requirements 1.3, 1.4, 1.6**

The `balance-before.md` file has 12 rows, one for each Ghost_Count and Skill. Each row holds the values from the Balance_Report with no change.
### Property 2: Missing caught time shown as a dash

**Validates: Requirements 1.5**

Where the Balance_Report has no caught time, such as for the perfect Skill, the `balance-before.md` file shows "-".
### Property 3: Search settings restored

**Validates: Requirements 2.7**

After the search, the in-memory START_GAP_M and SNAG_GAP_M are put back to 10 and -3.
### Property 4: Each count has a full row in each per-count option

**Validates: Requirements 3.1, 3.2**

Both per-count options in `balance-after.md` give START_GAP_M, SNAG_GAP_M, CLEAN_PASS_GAP_M, good Escape_Rate and casual Escape_Rate for each Ghost_Count from 1 to 4.
### Property 5: The untested option is marked

**Validates: Requirements 3.3**

The `balance-after.md` file says that the rule change option has not been tested.
### Property 6: Game code does not change

**Validates: Requirements 3.4, 3.5**

No constant and no rule in `games/ghost-run/` changes. START_GAP_M stays 10, SNAG_GAP_M stays -3 and CLEAN_PASS_GAP_M stays 1.

## Error Handling

The records carry no runtime behaviour, so no error paths apply. If a value in a record is unclear, the record is corrected by a new spec, not edited silently here.

## Testing Strategy

No property-based tests and no unit tests. The spec has no code. Its checkpoint is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root, as the requirements state.

## Decisions

- **Records only.** The spec writes no code and changes no constant or rule. The three `balance-*.md` files are described here, not re-run.
- **No option is picked.** `balance-after.md` leaves the choice to the play-tester.
- **Ghost_Count 1 was searched through the MCP; the other counts came from a script.** The MCP route stopped after about 38 simulate calls. The script used the same simulate code, so its numbers are comparable.
- **Numbers are taken as recorded.** The figures are copied as written and are not checked again in this spec.
- **No property-based tests.** The spec has no code to test. Its checkpoint is the existing type check and test run.
