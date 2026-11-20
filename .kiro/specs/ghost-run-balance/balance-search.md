# Ghost Run balance search

## Kiro search result (ghost 1 only, 200 rounds)

| ghosts | START_GAP_M | SNAG_GAP_M | good escape | casual escape | status |
|--------|-------------|------------|-------------|---------------|--------|
| 1 | 2 | -3.5 | 0.735 | 0.245 | near miss: casual 0.245, target 0.25-0.50 |
| 2 | not tuned | not tuned | 0.84 (baseline) | 0.085 (baseline) | not in range |
| 3 | not tuned | not tuned | 0.54 (baseline) | 0.005 (baseline) | not in range |
| 4 | not tuned | not tuned | 0.26 (baseline) | 0.00 (baseline) | not in range |

"Not tuned" in this table means only that the Kiro MCP search did not tune that count. The wider search tuned all four counts; its final numbers per Ghost_Count are in "Best numbers" below.

Targets: good 0.55-0.75, casual 0.25-0.50, perfect 1.00.
Settings: seed 1, 200 rounds, timingErrorMs 0. Miss rate per skill: good 0.1, casual 0.25, perfect 0.
CLEAN_PASS_GAP_M stayed at 1. Perfect escape was not re-checked after changes.

Search stopped at about 38 simulate calls, before ghosts 2-4 were tried.
Ghost 1 found no setting where good and casual are both in range. The closest
point is START 2, SNAG -3.5. Changing START and SNAG moves good and casual
together, so the window is narrow. START also moves in steps: 2.05 and 2.1
returned identical results.

In-memory settings were restored to START_GAP_M 10 and SNAG_GAP_M -3 after the search.

## Tried numbers (ghost 1 unless noted)

| # | ghosts | START_GAP_M | SNAG_GAP_M | good escape | casual escape | note |
|---|--------|-------------|------------|-------------|---------------|------|
| 0 | 1 | 10 | -3 | 0.99 | 0.81 | baseline |
| 1 | 2 | 10 | -3 | 0.84 | 0.085 | baseline |
| 2 | 3 | 10 | -3 | 0.54 | 0.005 | baseline |
| 3 | 4 | 10 | -3 | 0.26 | 0.00 | baseline |
| 4 | 1 | 10 | -10 | 0.54 | 0.065 | |
| 5 | 1 | 10 | -6 | 0.825 | 0.265 | |
| 6 | 1 | 10 | -7 | 0.76 | 0.18 | |
| 7 | 1 | 8 | -6 | 0.78 | 0.195 | |
| 8 | 1 | 15 | -10 | 0.69 | 0.095 | |
| 9 | 1 | 10 | -4 | 0.965 | 0.595 | |
| 10 | 1 | 4 | -4 | 0.78 | 0.28 | |
| 11 | 1 | 3 | -3.5 | 0.79 | 0.335 | |
| 12 | 1 | 1 | -3.5 | 0.65 | 0.19 | |
| 13 | 1 | 2 | -3.5 | 0.735 | 0.245 | closest |
| 14 | 1 | 2.1 | -3.5 | 0.76 | 0.285 | |
| 15 | 1 | 2.05 | -3.5 | 0.76 | 0.285 | same as 2.1 |
| 16 | 1 | 2 | -3.75 | 0.72 | 0.215 | |

## Who searched what

Kiro (Haiku) searched through the MCP tools, `set_game_setting` and `ghost_run_simulate`, and covered ghost 1 only (0.28 credits, its chat output is the table above). The wider search below was run by a script with the same simulate code, not through Kiro's MCP calls.

## Wider search (scripted over the same simulate code)

The wider search was a scripted
grid and random search over START_GAP_M, SNAG_GAP_M and CLEAN_PASS_GAP_M (about 2500 simulations, skills
good 0.1 and casual 0.25 miss rate, perfect re-checked at the end). Findings:

- Ghosts 1 and 2 reach both targets, but only with a START_GAP_M of 1 to 1.5 m. A bigger start gap lifts "good" above 0.9.
- Ghosts 3 and 4 cannot reach both targets with these three constants. Good (10 % miss) and casual (25 % miss) are too far apart
  in total misses: any setting with casual 0.25 or more gives good 0.85 or more.
- Seeds 2 and 7 gave the same numbers at 1000 rounds, so the seed matters little at that size.

Best numbers, the final numbers for Ghost_Count 1 to 4 (1000 rounds, seed 1; escape rates perfect / good / casual):

| ghosts | START_GAP_M | SNAG_GAP_M | CLEAN_PASS_GAP_M | perfect | good | casual |
|--------|-------------|------------|------------------|---------|------|--------|
| 1 | 1   | -2.3 | 0.8  | 1.00 | 0.753 | 0.275 |
| 2 | 1   | -2   | 2.25 | 1.00 | 0.747 | 0.284 |
| 3 | 1   | -0.7 | 2.5  | 1.00 | 0.900 | 0.491 |
| 4 | 1.5 | -0.8 | 5    | 1.00 | 0.852 | 0.391 |

### Search with START_GAP_M of 6 m or more (400 rounds per sample; verified at 1000 rounds)

The lead asked for a start gap of at least 6 m so the HUD marker does not start at the hands.
Targets for this search: good 0.75-0.90, casual 0.30-0.60, perfect 1.00.

| ghosts | START_GAP_M | SNAG_GAP_M | CLEAN_PASS_GAP_M | perfect | good | casual |
|--------|-------------|------------|------------------|---------|------|--------|
| 1 | 6 | -3.8 | 0.75 | 1.00 | 0.876 | 0.305 |
| 2 | 6 | -3.4 | 2.75 | 1.00 | 0.915 | 0.333 |
| 3 | 7 | -2.7 | 4.75 | 1.00 | 0.958 | 0.364 |
| 4 | 6 | -1.5 | 4.5  | 1.00 | 0.965 | 0.334 |
