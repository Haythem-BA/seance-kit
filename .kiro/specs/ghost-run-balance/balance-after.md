# Ghost Run balance proposal (no code change)

No constant and no rule in `games/ghost-run/` has been changed. The numbers in `games/ghost-run/constants.ts` are the ones in `balance-before.md`.
This file lists three options for the person who play-tests. All numbers come from `balance-search.md`
(seed 1, 1000 rounds). Escape rates are perfect / good (10 % miss) / casual (25 % miss).

Baseline (200 rounds): good 0.99 / 0.84 / 0.54 / 0.26 and casual 0.81 / 0.09 / 0.01 / 0.00 for 1 to 4 ghosts.
The main problem is that more ghosts lose faster, because a snag costs `SNAG_GAP_M` for each missed ghost.

## Option 1: a per-ghost-count table with a small start gap

| ghosts | START_GAP_M | SNAG_GAP_M | CLEAN_PASS_GAP_M | good | casual |
|--------|-------------|------------|------------------|------|--------|
| 1 | 1   | -2.3 | 0.8  | 0.753 | 0.275 |
| 2 | 1   | -2   | 2.25 | 0.747 | 0.284 |
| 3 | 1   | -0.7 | 2.5  | 0.900 | 0.491 |
| 4 | 1.5 | -0.8 | 5    | 0.852 | 0.391 |

Risk: a start gap of 1 to 1.5 m puts the gap marker at the hands from second 0, and one early miss can end the round.
Cost: `step.ts` must read the three constants by ghost count, and the MCP override hook and `set_game_setting` must learn tables.

## Option 2: a per-ghost-count table with a start gap of 6 m or more

| ghosts | START_GAP_M | SNAG_GAP_M | CLEAN_PASS_GAP_M | good | casual |
|--------|-------------|------------|------------------|------|--------|
| 1 | 6 | -3.8 | 0.75 | 0.876 | 0.305 |
| 2 | 6 | -3.4 | 2.75 | 0.915 | 0.333 |
| 3 | 7 | -2.7 | 4.75 | 0.958 | 0.364 |
| 4 | 6 | -1.5 | 4.5  | 0.965 | 0.334 |

Good players escape almost every time (0.88 to 0.97), and casual players escape about one round in three. This is the
easiest to live with in play, but it is forgiving for good players. Same code cost as option 1.

## Option 3: a rule change, snag cost per wave instead of per missed ghost

Not tested. With the per-ghost cost, good and casual players are far apart in total misses at 3 and 4 ghosts, so no
set of the three constants gives good 0.75 to 0.90 together with casual 0.30 or more at a start gap of 6 m or more
(see option 2). A flat cost for each snagged wave would make the cost depend on whether a wave was missed at all, not on how
many ghosts missed it. This changes a rule in `games/ghost-run/rules/step.ts` and needs a new search after the change.

## Decision

Left to the person who play-tests. The spec records the report, the search and these options only.
