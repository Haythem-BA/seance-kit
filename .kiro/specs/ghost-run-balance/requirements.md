# Requirements Document

## Introduction

This spec records the Ghost Run balance work. It changes no code, no constant and no rule.

1. `balance-before.md` holds the Balance_Report taken before any change, with the MCP tool `ghost_run_balance_report`, seed 1 and 200 rounds.
2. `balance-search.md` records the numbers that were tried, and who tried them. Kiro searched 1 ghost through the MCP tools. A script that uses the same simulate code searched the other counts.
3. `balance-after.md` records three options for the next balance pass. It states that the constants in `games/ghost-run/constants.ts` did not change.

This spec does not change `games/ghost-run/constants.ts`, the rules in `games/ghost-run/rules/`, or any other file outside `.kiro/specs/ghost-run-balance/`. The only file this spec writes is `requirements.md`. The three `balance-*.md` files already exist and this spec only describes them.

The checkpoint for this spec is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root.

## Glossary

- **Ghost_Run**: The game whose code lives in `games/ghost-run/`.
- **Balance_Report**: The table returned by the MCP tool `ghost_run_balance_report`. It gives, for each Ghost_Count and Skill, the escape rate, the end gap, the snag count and the caught time.
- **Ghost_Count**: The number of ghosts in a round, from 1 to 4.
- **Skill**: The player skill level used in a simulation. It is one of perfect, good or casual. A miss rate sets each level: good misses 10 % of jumps, casual misses 25 % of jumps, and perfect misses none.
- **Escape_Rate**: The share of simulated rounds that end ESCAPED, written as a number from 0 to 1.
- **START_GAP_M**: The start gap constant in `games/ghost-run/constants.ts`. It is the distance in metres between the ghosts and the Shroud at the start of a round.
- **SNAG_GAP_M**: The snag cost constant in `games/ghost-run/constants.ts`. It is the distance in metres lost for each missed ghost.
- **CLEAN_PASS_GAP_M**: The clean pass constant in `games/ghost-run/constants.ts`. It is the distance in metres gained for a jump that every ghost makes in time.
- **Simulate_Code**: The simulation code that `ghost_run_simulate` and the Balance_Report both call. The script used for the wider search calls the same code.
- **Start_Gap_Option**: One of the two per-count options in `balance-after.md`. Option 1 uses a start gap of 1 to 1.5 m. Option 2 uses a start gap of 6 m or more.

## Requirements

### Requirement 1: Balance_Report before any change

**User Story:** As a balance tuner, I want the untouched Balance_Report on record, so that every later number can be compared with the starting point.

#### Acceptance Criteria

1. THE `balance-before.md` file SHALL state that the Balance_Report was produced by the MCP tool `ghost_run_balance_report`.
2. THE `balance-before.md` file SHALL state that the Balance_Report used seed 1 and 200 rounds.
3. THE `balance-before.md` file SHALL contain one row for each combination of Ghost_Count 1, 2, 3 and 4 and Skill perfect, good and casual, which is 12 rows.
4. THE `balance-before.md` file SHALL give, for each row, the escape, end_gap_m, snags and caught_s values exactly as the Balance_Report returned them.
5. THE `balance-before.md` file SHALL show "-" for caught_s where the Balance_Report has no caught time, as it does for the perfect Skill.
6. THE `balance-before.md` file SHALL NOT change any value from the Balance_Report.

### Requirement 2: Search numbers and who ran them

**User Story:** As a balance tuner, I want the searched numbers and the person or script behind each one recorded, so that a later reader can trust or repeat the search.

#### Acceptance Criteria

1. THE `balance-search.md` file SHALL state that Kiro searched Ghost_Count 1 through the MCP tools `set_game_setting` and `ghost_run_simulate`.
2. THE `balance-search.md` file SHALL state that a script using the Simulate_Code searched the wider grid and random search over START_GAP_M, SNAG_GAP_M and CLEAN_PASS_GAP_M, and that this script did not run through Kiro's MCP calls.
3. THE `balance-search.md` file SHALL list each tried setting in one table, with its Ghost_Count, START_GAP_M, SNAG_GAP_M, good Escape_Rate and casual Escape_Rate.
4. THE `balance-search.md` file SHALL state the miss rates and the settings used for the search: timingErrorMs 0, good miss rate 0.1, casual miss rate 0.25, and perfect miss rate 0.
5. THE `balance-search.md` file SHALL give, for each Ghost_Count, the final chosen numbers, or state that the count was not tuned.
6. THE `balance-search.md` file SHALL record the 1000-round verification results for the wider search and for the search with START_GAP_M of 6 m or more.
7. THE `balance-search.md` file SHALL state that the START_GAP_M and SNAG_GAP_M in-memory settings were restored to 10 and -3 after the search.

### Requirement 3: Balance options and the constants that did not change

**User Story:** As a balance tuner, I want three options written down with their costs, so that the choice can be made later without rerunning the search.

#### Acceptance Criteria

1. THE `balance-after.md` file SHALL record three options: a per-count table with a small start gap, a per-count table with a start gap of 6 m or more, and a rule change that makes the snag cost per wave instead of per missed ghost.
2. THE `balance-after.md` file SHALL give, for each per-count option, the START_GAP_M, SNAG_GAP_M, CLEAN_PASS_GAP_M, good Escape_Rate and casual Escape_Rate for each Ghost_Count from 1 to 4.
3. THE `balance-after.md` file SHALL state that the rule change option has not been tested.
4. THE `balance-after.md` file SHALL state that no constant and no rule in `games/ghost-run/` was changed.
5. THE constants in `games/ghost-run/constants.ts` SHALL keep their values from before this spec: START_GAP_M 10, SNAG_GAP_M -3 and CLEAN_PASS_GAP_M 1.

## Decisions

- **Records only.** This spec changes no code, no constant and no rule. The only file it writes is `requirements.md`, and the three `balance-*.md` files are read and left as they are.
- **No option is picked.** `balance-after.md` leaves the choice to the play-tester, and this spec does not override that.
- **Kiro searched only Ghost_Count 1 through the MCP.** The other counts came from a script with the same Simulate_Code. The MCP route stopped at about 38 simulate calls, before counts 2 to 4 were tried.
- **Numbers are taken as recorded.** The figures in the balance files are copied as written. They are not re-run in this spec.
- **No property-based tests.** This spec has no code, so no test is added for it. The checkpoint is the existing type check and test run.
