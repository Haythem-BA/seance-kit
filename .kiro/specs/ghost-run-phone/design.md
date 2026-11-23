# Design Document: ghost-run-phone

## Overview

This design replaces the Ghost Run phone stub with the Stitchwork Phone views: Ready, Play (flick and tap), Snagged, Watch and End. It follows `requirements.md` in this folder. The Round_Host, the rules and the Screen do not change.

`mountGhostRunPhone` keeps its path and export name. The page entry `clients/phone/ghost-run.ts` calls the new `preparePhonePage(document)` before the Phone_Shell starts, so the start and join views get the game's style and fonts. Views are pure DOM builders that set text with `textContent`. Jump counting stays in `kit/inputs/flick-input.ts`. The phone adds no tap listener of its own.

## Architecture

```mermaid
flowchart LR
  PE["clients/phone/ghost-run.ts (page entry)"] --> PP["games/ghost-run/phone.ts (preparePhonePage)"]
  PE --> PH["games/ghost-run/phone.ts (mountGhostRunPhone)"]
  PH --> VW["games/ghost-run/phone/views.ts (DOM builders)"]
  VW --> TX["games/ghost-run/phone/text.ts (strings, numbers)"]
  VW --> TH["games/ghost-run/theme.ts"]
  PP --> PS["games/ghost-run/look/phone-style.ts (injectPhoneStyle)"]
  PP --> FO["games/ghost-run/look/fonts.ts (ensureFonts)"]
  PH --> FI["kit/inputs/flick-input.ts (Flick_Input)"]
```

Import rule: files in `games/ghost-run/` import only `kit/{lobby,sync,inputs,outputs,phantoms}`, their own folder, `theme.ts` and `constants.ts`. None imports `clients/`.

## Files

| File | Kind | Contents |
|---|---|---|
| `games/ghost-run/phone.ts` | DOM | `preparePhonePage` (page style and fonts, run once before the shell) and `mountGhostRunPhone`: wiring, view state, snag timer, `signal` call, `dispose`. |
| `clients/phone/ghost-run.ts` | page entry (changed) | Calls `preparePhonePage(document)` before `startPhoneShell`. Its only `games/` import is `games/ghost-run/phone.ts`. |
| `games/ghost-run/phone/views.ts` | DOM | Builders for Ready, Play, Snagged, Watch and End. Inline SVG ghost (uses `GHOST_BODY_PATH`) and knot. |
| `games/ghost-run/phone/text.ts` | pure | All strings, `positionText(ghost)`, `formatRoundEnd(p)`, `SEAT_NAMES` lookup. |
| `games/ghost-run/phone/constants.ts` | pure | `SNAG_MS`, `PHONE_VIEWPORT`. |
| `games/ghost-run/look/phone-style.ts` | DOM | CSS text for the shell sections and game views, and `injectPhoneStyle(doc)`, which adds it to the page. |
| `games/ghost-run/theme.ts` | pure | Adds `SEAT_NAMES`. |
| `kit/inputs/flick-input.ts` | kit | Adds `onMode` and `countTaps` (see Components). |

## View states

| State | Entered by | Shows | Leaves when |
|---|---|---|---|
| Ready | Join, or `phase` lobby | "YOU ARE A GHOST", linen badge, "I'M READY" | `ghost-index` (to Play), `snag` (to Snagged), `watch`, `round-end` |
| Play | `ghost-index` with 0 to 3 | Seat badge, "YOU ARE THE <SEAT_NAME> GHOST", position text, flick text and up-arrow, or "TAP TO JUMP" in tap mode | `snag` (to Snagged), `watch`, `round-end`, `phase` lobby |
| Snagged | `snag` | "SNAGGED!", "The team is hauling you over", knot | Timer of `SNAG_MS` ends (to Play if an index is held, else Ready), or any other view change |
| Watch | `watch` | "You are watching this round" | `round-end`, `phase` lobby |
| End | `round-end` | ESCAPED! or CAUGHT!, distance and snags | `phase` lobby |

Rules that apply to every row:

- Any message that changes the view cancels the snag timer first. A second `snag` while Snagged cancels the old timer and starts a new `SNAG_MS` timer.
- `snag` always calls `signal()` once, whatever the current view.
- Tap mode changes the Play text only. The up-arrow and "FLICK UP to jump" are hidden while Tap mode is on.

## Components and Interfaces

`mountGhostRunPhone(parts)` keeps the stub's parts type (`doc`, `win`, `link`, `view`, `grants`, `signal`, `now`, `setTimer`). It does not inject style or fonts, because it runs only after the Touch to start tap and the join. The page entry calls `preparePhonePage` first.

```ts
// phone.ts
export function preparePhonePage(doc: Document): void; // calls ensureFonts(doc), then injectPhoneStyle(doc); called once by clients/phone/ghost-run.ts before startPhoneShell
// look/phone-style.ts
export function injectPhoneStyle(doc: Document): void;
// views.ts (each builder replaces the joined section's children)
export function showReady(view: HTMLElement, seat: number | null): void;
export function showPlay(view: HTMLElement, ghost: number, mode: FlickMode): void;
export function showSnagged(view: HTMLElement): void;
export function showWatch(view: HTMLElement): void;
export function showEnd(view: HTMLElement, outcome: "ESCAPED" | "LOST", distance: number, snags: number): void;

// text.ts
export const SEAT_NAMES: readonly string[]; // theme.ts: RED, MUSTARD, MINT, SKY-WHITE
export function positionText(ghost: number): string; // "1st in the row" ... "4th in the row"
export function formatRoundEnd(p: Record<string, unknown>): { outcome: string; distance: string; snags: string };
```

Changes to `kit/inputs/flick-input.ts`:

- `onMode?: (mode: FlickMode) => void`. Called from `onWaitEnd` and `onMotion` only when the mode value changes. Never called after `stop()`.
- `countTaps?: () => boolean`, default `() => true`. `onPageTap` returns early when it is false. The phone passes `() => playViewShown`, so taps on Join, the name field or "Join again" are not counted.

Both fields pass through `mountFlickInput`'s `...opts`, so the wrapper needs no change.

## Message handling

- `ghost-index`: `ghost` is a number from 0 to 3, or the message is ignored. Store the index, show Play.
- `snag`: cancel any timer, call `signal()`, show Snagged, start the `SNAG_MS` timer.
- `watch`: show Watch.
- `round-end`: `outcome` is "ESCAPED" or "LOST" (from `rules/step.ts`). Show End. `distance` is shown as `Math.floor` metres. `snags` is shown as a whole number. Any value that fails `Number.isFinite` is shown as "0".
- `phase` with `ph` "lobby": clear the held index, show Ready.
- All message data reaches the DOM through `textContent`. No `innerHTML`.

## Data Models

Inbound payloads (read-only, produced by the Round_Host):

- `ghost-index`: `{ k: "ghost-index", ghost: number }`. Valid when `ghost` is 0 to 3.
- `snag`: `{ k: "snag" }`.
- `watch`: `{ k: "watch" }`.
- `round-end`: `{ k: "round-end", outcome: "ESCAPED" | "LOST", distance: number, snags: number }`. Non-finite numbers show as "0".
- `phase`: `{ k: "phase", ph: "lobby" | ... }`. Only "lobby" changes the view.

Local state inside `mountGhostRunPhone`: `ghostIndex: number | null`, `flickMode: FlickMode`, `playViewShown: boolean`, `snagTimer: Cancel | null`.

## Constants

- Strings in `text.ts`, copied from `requirements.md` exactly: "YOU ARE A GHOST", "YOU ARE THE <SEAT_NAME> GHOST", "I'M READY", "FLICK UP to jump", "TAP TO JUMP", "SNAGGED!", "The team is hauling you over", "You are watching this round", "ESCAPED!", "CAUGHT!", "m run", "snags", "1st in the row", "2nd in the row", "3rd in the row", "4th in the row".
- `SNAG_MS = 1000` in `phone/constants.ts`.
- `PHONE_VIEWPORT = { width: 390, height: 664 }` in `phone/constants.ts`, used by the style as the fixed view size.
- Colours from `PALETTE`, `SEAT_COLOURS` and `SHROUD` only. `SEAT_NAMES` is added to `theme.ts`.
- `GHOST_COLOURS` is removed from `phone.ts`.

## Correctness Properties

### Property 1: Position text follows the Ghost_Index

**Validates: Requirements 3.3**

The Play_View shows "1st in the row" for Ghost_Index 0, "2nd" for 1, "3rd" for 2 and "4th" for 3.
### Property 2: A bad ghost-index is ignored

**Validates: Requirements 3.4**

A `ghost-index` message with a `ghost` value that is not a number from 0 to 3 changes nothing. The current view stays.
### Property 3: The Ghost_Index survives a reconnect

**Validates: Requirements 3.5, 2.5**

The held Ghost_Index stays across a reconnect on the same page. Only a `phase` message with `ph` "lobby" clears it.
### Property 4: Jump text follows the mode

**Validates: Requirements 4.3, 4.5, 4.6**

In Tap_Mode the Play_View shows "TAP TO JUMP" and no up-arrow. In flick mode it shows the flick text and the arrow. Other views show no jump text.
### Property 5: Only Play_View taps count

**Validates: Requirements 4.7**

A page tap counts as a Jump only while the Play_View is shown. Taps on the Join button or the name field never count.
### Property 6: Bad round-end numbers show 0

**Validates: Requirements 6.5**

If `distance` or `snags` in a `round-end` message is not a number, the End_View shows "0" for that value.
### Property 7: Message data is never HTML

**Validates: Requirements 6.6**

The text of every Phone_View is set with `textContent`. Message data is never put in `innerHTML`.
### Property 8: Brightness changes at most 3 times a second

**Validates: Requirements 6.7**

While any Phone_View is shown, no element changes brightness more than 3 times in one second.

## Error Handling

- Unknown or non-number `ghost` values: ignored, the current view stays.
- Non-object payloads: ignored (the existing `fieldsOf` check).
- A `setInput` throw: handled inside the kit, which keeps the count.
- `dispose()`: cancels the snag timer, the message listener and the Flick_Input, then clears the view. No view is drawn after it.
- A font that fails to load: `ensureFonts` leaves the fallback stacks in place.

## Testing Strategy

Example tests only. No property-based tests. Tests run in Vitest with happy-dom (add it as an exact-pinned dev dependency if it is not already in `package.json`).

- `games/ghost-run/phone.test.ts`: wiring with a fake link. Checks that `ghost-index`, `snag`, `watch`, `round-end` and lobby `phase` change the view. Checks that `signal` is called exactly once per `snag`, that a second `snag` restarts the timer, that no `navigator.vibrate` is called, that `setInput` sends `[0, 1]` with no motion grant, and that `dispose()` clears the view and stops the timer. Uses a fake `setTimer`. Also checks `preparePhonePage` with a happy-dom document: it mocks `ensureFonts` and `injectPhoneStyle` with `vi.mock`, and checks that each is called once with that document.
- `games/ghost-run/phone/views.test.ts`: DOM text for each view, including the seat name in Play and the Snagged text. Checks the knot and ghost SVG exist and that no `innerHTML` is set from message data.
- `games/ghost-run/phone/text.test.ts`: `positionText` for 0 to 3, `SEAT_NAMES` order, and `formatRoundEnd` for numbers, `NaN`, strings and missing fields.
- `kit/inputs/flick-input.test.ts`: additions for `onMode` (called on change only, not after `stop()`) and `countTaps` (taps ignored when the gate is false).
- `tests/imports.test.ts` must stay green. It checks the import rules above.

## Decisions

- **Page style set before the shell.** `preparePhonePage(doc)` in `games/ghost-run/phone.ts` runs from the page entry `clients/phone/ghost-run.ts` before `startPhoneShell`. It calls `ensureFonts(doc)` and `injectPhoneStyle(doc)`. `mountGhostRunPhone` is too late: it runs only after the Touch to start tap and the join, so the start and join views would stay unstyled. `clients/phone/ghost-run.ts` imports `games/ghost-run/phone.ts`. `tests/imports.test.ts` allows that one import (the `clients/phone/ghost-run.ts` to `games/ghost-run/phone.ts` entry in `checkRelative`), and it passes with the named import of `preparePhonePage`. Only the Ghost Run page calls `preparePhonePage`, so Spirit Board pages are unaffected. This changes requirement 1.3.
- **Phone style in a new file.** `games/ghost-run/look/phone-style.ts` holds the phone CSS. `look.ts` stays the screen's style and is not changed. This changes the glossary entry for Phone_Style.
- **Phone style targets the shell sections.** The start and join sections have no `.start-view` class, because `ghost-run` passes no `joinHeader`. The style targets `#app > section` and the game's view element. Requirement 1.5 must name these selectors instead of `.start-view`.
- **Pre-round taps gated.** The page-tap listener is live from `createGame`, before the join form, so taps on Join or the name field could count as Jumps. `countTaps` returns true only while the Play view is shown. This needs a matching acceptance criterion in `requirements.md`, which this design does not add.
- **Ready view with a seat name is unreachable.** Requirement 2.3 shows a seat name while an index is held. But 2.1 shows Ready only with no index, and a `ghost-index` switches to Play. The Ready view therefore never shows a seat name. Requirement 2.3 must be fixed or removed.
- **Round-end distance uses floor.** `distance` is shown as `Math.floor` whole metres.
- **cleanWaves not shown.** Requirement 6.5 names `cleanWaves`, but 6.4 shows only distance and snags. This design does not show `cleanWaves`. Requirement 6.5 must drop it.
- **Snag timer cancels on any view change.** A `ghost-index`, `watch`, `round-end` or lobby `phase` during Snagged replaces the view and cancels the timer. A second snag restarts the timer.
- **Haptics off.** Snag uses `signal()` only, which plays sound and a screen flash, per the tech rules.
- **Tap counting stays in the kit.** The phone never adds a `pointerdown` listener. Tap mode changes come through `onMode`.
- **Inline SVG for art.** Ghost badge and knot are inline SVG. The ghost reuses `GHOST_BODY_PATH`.
