# Design Document: ghost-run-polish

## Overview

This design changes two strings on the Screen of Ghost Run. Nothing else changes: no layout, colour, font, size, rule or input. Each change edits one string literal. The design adds no module, no constant and no test.

Main decisions:

- **Edit the literals in place.** `endLabels` already returns the label text, and `lobby-view.ts` sets the tagline text directly. A shared constant would add a file for two strings, so none is added.
- **Change only the two tests that quote the old strings.** No new test is added. The tagline has no test today, so the check that the old text is gone is a search in the verification step.
- **Leave the phone view alone.** `games/ghost-run/phone.ts` already shows "m run" (checked by `phone.test.ts`), so it needs no change.
- **Leave the older specs alone.** `ghost-run-screen` still quotes the old strings. The requirements of this spec say this spec applies where they differ, so those files are not edited.

## Architecture

No new files, modules or dependencies. The change touches two existing source files and two existing test files:

- `games/ghost-run/screen/lobby-view.ts`
- `games/ghost-run/screen/frame.ts`
- `games/ghost-run/screen/frame.test.ts`
- `games/ghost-run/screen/end-view.test.ts`

`end-view.ts` renders the plates from `endLabels`, so it needs no edit.

## Components and Interfaces

The interfaces stay the same. Only the values change.

| File | Line | Old | New |
|---|---|---|---|
| `games/ghost-run/screen/lobby-view.ts` | 147 | `"Four little ghosts. One thread. Run."` | `"Little ghosts. One thread. Run."` |
| `games/ghost-run/screen/frame.ts` | 186 | `label: "run"` | `label: "m run"` |

On `frame.ts` line 186 the `value` stays `String(Math.round(result.distance))`. The font, line height and position on `lobby-view.ts` lines 146 to 149 do not change.

The two test expectations that change:

| File | Line | Old expectation | New expectation |
|---|---|---|---|
| `games/ghost-run/screen/frame.test.ts` | 154 | `{ value: "120", label: "run" }` | `{ value: "120", label: "m run" }` |
| `games/ghost-run/screen/end-view.test.ts` | 49 | `{ value: "42", label: "run" }` | `{ value: "42", label: "m run" }` |

`games/ghost-run/phone.test.ts` expects "42 m run" from the phone. That output does not change.

## Data Models

None. No type, state or stored value changes. The Stat_Plate value is still the distance rounded to whole metres, and the other two plates are unchanged.

## Correctness Properties

### Property 1: The tagline is the same for every lobby size

**Validates: Requirements 1.1, 1.3**

In the lobby, the Lobby_View shows "Little ghosts. One thread. Run." for 1, 2, 3 or 4 connected humans.
### Property 2: The old tagline never shows

**Validates: Requirements 1.4**

The Lobby_View never shows "Four little ghosts. One thread. Run."
### Property 3: Tagline style does not change

**Validates: Requirements 1.2**

The Tagline keeps the same font, size, colour, position and line height as the text it replaces.
### Property 4: The first plate says "m run"

**Validates: Requirements 2.1, 2.4**

The first Stat_Plate of the End_View has the label "m run" and never the label "run" alone.
### Property 5: The distance value is still rounded

**Validates: Requirements 2.2**

The value of the first Stat_Plate is the run distance rounded to whole metres. A distance of 120.4 m reads "120 m run".
### Property 6: Other plates do not change

**Validates: Requirements 2.3**

The second plate shows the clean wave count with "clean waves". The third plate shows the snag count with "snags".

## Error Handling

None needed. A string literal change cannot throw. If a test fails after the edit, the test is one of the two listed above, and its expectation is the only thing to correct.

## Testing Strategy

Example-based tests only, as the existing suite already is. Run:

1. `vitest --run`. The two changed expectations must pass, and no other test may change result.
2. `tsc --noEmit`. The string edits must not break types.
3. Search `games/ghost-run/` for `Four little ghosts` and `label: "run"`. Neither may match.
