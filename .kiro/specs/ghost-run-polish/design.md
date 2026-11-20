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

## Error Handling

None needed. A string literal change cannot throw. If a test fails after the edit, the test is one of the two listed above, and its expectation is the only thing to correct.

## Testing Strategy

Example-based tests only, as the existing suite already is. Run:

1. `vitest --run`. The two changed expectations must pass, and no other test may change result.
2. `tsc --noEmit`. The string edits must not break types.
3. Search `games/ghost-run/` for `Four little ghosts` and `label: "run"`. Neither may match.
