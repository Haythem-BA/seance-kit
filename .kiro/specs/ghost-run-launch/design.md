# Design Document: ghost-run-launch

## Overview

This design launches Ghost Run. It follows `requirements.md` in this folder and changes five things: the picker card, the server redirects, two rule lines in the Spirit Board lobby, two whole-round outcome tests, and the steering docs. The Ghost Run rules, Round_Host, Screen and Phone do not change. One exception is flagged under Decisions (an optional injected dependency on the Round_Host, needed for the LOST test).

## Architecture

```mermaid
flowchart LR
  GT["clients/picker/games.ts"] --> PK["clients/picker/picker.ts (renders cards, unchanged)"]
  SF["server/static-files.ts (REDIRECTED_PATHS)"]
  LV["games/spirit-board/screen/lobby-view.ts (rule lines)"]
  OT["tests/ghost-run-outcomes.test.ts"] --> FK["tests/helpers/ghost-run-fakes.ts"]
  GR["tests/ghost-run.test.ts"] --> FK
  FK --> RH["games/ghost-run/host/round-host.ts (unchanged behaviour)"]
```

No new imports cross the rules in `structure.md`. The helper lives in `tests/`, which may import from `games/` and `kit/`.

## Files

| File | Kind | Change |
|---|---|---|
| `clients/picker/games.ts` | data | Ghost Run entry: `status` "live", `href` "/ghost-run/". `name`, `line`, `picture` and position stay as they are. |
| `clients/picker/games.test.ts` | test | Assert live status and href; drop the "coming-soon" assertion. |
| `clients/picker/picker.test.ts` | test | Add two tests: a Live_Card `<a>` with href "/ghost-run/", and no Coming_Soon_Card for Ghost Run. |
| `server/static-files.ts` | server | Add "/ghost-run" and "/ghost-run/phone" to `REDIRECTED_PATHS`; list them in the comment above it. |
| `server/static-files.test.ts` | test | Add one test each for requirements 2.1, 2.2, 2.3 and 2.5. |
| `games/spirit-board/screen/lobby-view.ts` | DOM | Add three `rule-line` paragraphs after the task paragraph, before the QR card. |
| `games/spirit-board/screen/lobby-view.test.ts` | test | Add one test for the three rule lines (text, order, class, no `task` class). Existing tests unchanged. |
| `tests/helpers/ghost-run-fakes.ts` | test helper (new) | Exports the fake link, clock, scheduler, seeded random source and Phantom factory, plus `runRound`. |
| `tests/ghost-run.test.ts` | test | Import the fakes from the helper instead of defining them. Its assertions do not change. |
| `tests/ghost-run-outcomes.test.ts` | test (new) | Two whole-round tests: ESCAPED, and LOST with Play_Again and a second round. |
| `games/ghost-run/host/round-host.ts` | host | Adds one optional dependency, `phantomJumps` (see Decisions). Default behaviour unchanged. |
| `.kiro/steering/product.md` | steering | Replace the Game 2 heading and body. |
| `.kiro/steering/structure.md` | steering | Rename the `the-possessed/` line to `ghost-run/`; update the "Game folder name" example list. |

Files checked and not changed:

- `README.md` has no "possessed" text, so requirement 5.6 already holds. Its only job is the name, which the brief does not ask to add.
- `clients/picker/picker.ts` renders from `games.ts`, so it should need no edit. If its render of `card-live` differs from requirement 1.5, that is a finding to fix during implementation.
- `tests/imports.test.ts` keeps its fixture strings (see Decisions).
- Nothing under `.kiro/specs/` changes, per requirement 5.7.

## Components and Interfaces

### 1. Picker card (requirement 1)

Only the data changes. The Ghost Run entry becomes:

```ts
{ id: "ghost-run", name: "Ghost Run", line: "Jump together, escape the Shroud", picture: <unchanged>, status: "live", href: "/ghost-run/" }
```

`picker.test.ts` renders the list and checks the `<a class="card-live" href="/ghost-run/">` and that no Coming_Soon_Card exists for that entry.

### 2. Redirects (requirement 2)

```ts
const REDIRECTED_PATHS: ReadonlySet<string> = new Set([
  "/phone", "/spirit-board", "/spirit-board/phone", "/ghost-run", "/ghost-run/phone",
]);
```

The existing handler already builds `Location` as `${pathname}/${query}`, so query strings survive with no code change. "/ghost-run/" and "/ghost-run/phone/" are not in the set, so they fall through to the normal file path and return 200 (requirement 2.5).

### 3. Spirit Board rule lines (requirement 3)

Inside `createLobbyView`, the left column becomes:

```ts
const ruleLines = [
  "One of you reads the signs aloud.",
  "Another moves the pointer from what is said.",
  "Spell the ghost's name before the candle dies.",
].map((text) => el("p", "rule-line", text));
const left = el("div", "lobby-left");
left.append(title, task, ...ruleLines, qrCard, joinUrl, warnings, statusLine);
```

Each rule line takes its colour from `var(--c-gold)`. Its font family and size come from the same values the `.task` paragraph uses in the Spirit Board stylesheet. The implementer reads those values from the `.task` rule and copies them onto `.rule-line`, rather than re-deriving them. The rule lines use `rule-line`, not `task`, because `lobby-view.test.ts` counts elements with class `task`.

### 4. Outcome tests (requirement 4)

**Shared fakes.** `tests/ghost-run.test.ts` defines the fakes inline and exports none of them. Per requirement 4.3, they move to `tests/helpers/ghost-run-fakes.ts`:

```ts
export function makeFakeLink(room: string): { link: HostLink; privates: Sent[]; broadcasts: Json[]; players: PlayerEntry[]; inputListeners: Set<InputFn> };
export function makeClock(): { t: number };
export function makeScheduler(): { every: EveryFn; fire(): void };
export function makePhantomFactory(link: HostLink): () => PhantomSeat;
export function runRound(options: RunRoundOptions): RoundRecord;
// RoundRecord: { ticks, privates, broadcasts, result, host }
// RunRoundOptions: { seed: number; humanJumps: boolean; maxTicks: number; phantomJumps?: ... }
```

`runRound` is the loop that `tests/ghost-run.test.ts` now has inline. It runs ticks until the round has a result or `maxTicks` is reached. `ghost-run.test.ts` keeps the human counter increment, so its assertions do not change.

**ESCAPED test.** Uses `runRound` with no human Phone, the seed in the file, and Phantoms' default schedule. Asserts `ticks <= MAX_TICKS`, exactly one `round-end` broadcast, and `outcome === "ESCAPED"`.

**LOST test.** Same, but no Phantom jumps. Asserts `outcome === "LOST"` and `ticks <= MAX_TICKS`. Then it calls `host.playAgain()`, expects a `phase` broadcast with `ph: "lobby"`, calls `host.start()` and expects `"waiting"` (Phantoms still joining), and expects a new `ghost-index` private message to the human seat. It runs the second round to its end and expects two `round-end` broadcasts in total.

**Determinism (4.10).** Each test runs twice with the same seed and checks that outcome and tick count match.

## Data Models

Outcome tests read these shapes (already produced by the Round_Host and `rules/step.ts`):

- `round-end`: `{ k: "round-end", outcome: "ESCAPED" | "LOST", distance: number, cleanWaves: number, snags: number }`
- `ghost-index`: `{ k: "ghost-index", ghost: number, seats: number }`
- `phase`: `{ k: "phase", ph: "lobby" | ... }`

No new message types are added.

## Constants

- `MAX_TICKS = 10_000` in the outcome test file, matching `tests/ghost-run.test.ts`.
- `SEED` reused from `tests/ghost-run.test.ts`, moved to the helper.
- Rule line text is set in `lobby-view.ts` exactly as in requirement 3.1.

## Steering text (requirement 5)

`product.md`: heading "## Game 2: Ghost Run". The body has five points in this order: a team of up to 4 ghosts runs in a row on a thread; each player flicks the phone up to jump each obstacle in turn; a missed jump snags the whole team; a round lasts 60 s; reaching the door is ESCAPED, and being caught by the Shroud is LOST. The possessed bullets and the "OPEN" list are removed.

`structure.md`: `the-possessed/     same shape as spirit-board/` becomes `ghost-run/     same shape as spirit-board/`. The "Game folder name" line lists `spirit-board` and `ghost-run` as examples.

## Correctness Properties

### Property 1: Ghost Run is a live card

**Validates: Requirements 1.1, 1.3, 1.4, 1.5**

The Ghost Run entry is live, second in the list, and drawn as an `<a>` with href "/ghost-run/". No Coming_Soon_Card is drawn.
### Property 2: Short addresses redirect and keep the query

**Validates: Requirements 2.1, 2.2, 2.3**

"/ghost-run" and "/ghost-run/phone" answer 301 with a trailing slash in `Location`. A query string stays in `Location`.
### Property 3: Full addresses are not redirected

**Validates: Requirements 2.5**

"/ghost-run/" and "/ghost-run/phone/" answer 200 and never redirect.
### Property 4: Rule lines have a fixed text, order and class

**Validates: Requirements 3.1, 3.4**

The Spirit_Board_Lobby shows the three Rule_Lines with the exact texts, in order. Each has the class `rule-line` and none has the class `task`.
### Property 5: Spirit Board rules do not change

**Validates: Requirements 3.5**

No file under `games/spirit-board/rules/` is changed.
### Property 6: One round-end for each round

**Validates: Requirements 4.7, 4.9**

Each Phantom-only round broadcasts exactly one `round-end` message with the expected Outcome. After Play_Again, the second round adds one more.
### Property 7: Same runs, same results

**Validates: Requirements 4.10**

Two runs of the Outcome_Test_File give the same Outcomes and the same tick counts.
### Property 8: No "possessed" in the docs

**Validates: Requirements 5.6**

A case-insensitive search for "possessed" over `README.md` and `.kiro/steering/` finds nothing.

## Error Handling

- If the Round_Host ends a round with no `round-end` (for example the tick limit), the outcome test fails with the message from `runRound`, not a hang.
- `playAgain()` before the round is Ended is a no-op, as in the existing host. The LOST test only calls it after `round-end`.
- Redirect paths with an encoded `?` or `#` keep the existing path decoding behaviour.

## Testing Strategy

Example tests only. No property-based tests. Every criterion maps to a fixed example.

- `clients/picker/games.test.ts`: live status and href for Ghost Run.
- `clients/picker/picker.test.ts`: live `<a>` card with href "/ghost-run/"; no Coming_Soon_Card for Ghost Run.
- `server/static-files.test.ts`: 301 with `Location: /ghost-run/` (2.1); 301 with `Location: /ghost-run/phone/` (2.2); query kept, `/ghost-run?room=ABCD` to `/ghost-run/?room=ABCD` (2.3); 200 for `/ghost-run/` and `/ghost-run/phone/` (2.5).
- `games/spirit-board/screen/lobby-view.test.ts`: three rule lines with exact text and order, after the task and before the QR card, class `rule-line`, no `task` class.
- `tests/ghost-run.test.ts`: existing test passes after the fakes move (4.3).
- `tests/ghost-run-outcomes.test.ts`: ESCAPED round (4.4, 4.6, 4.7); LOST round (4.5, 4.6, 4.7); Play_Again to lobby and second round (4.8, 4.9); determinism across two runs (4.10).
- Checkpoint: `npx tsc --noEmit` and `npx vitest --run`, from the workspace root, single run.

## Decisions

- **Five builds, example tests only.** Each requirement maps to a fixed example, so no property tests are needed.
- **Picker: data change only.** `games.ts` changes; `picker.ts` is expected to render it unchanged.
- **Redirects: set entries only.** The existing redirect code already keeps the query string. Adding two entries is enough.
- **Rule lines use `rule-line`.** The `task` class is kept for the one existing task paragraph, which the lobby test counts.
- **Rule line font copied from `.task`.** The implementer reads the values from the stylesheet rather than guessing them. Not yet checked against the stylesheet.
- **Fakes moved to a helper.** Requirement 4.3 applies, since the fakes are not exported today. `tests/ghost-run.test.ts` keeps its assertions.
- **Phantom-only rounds need a human-free start (unverified).** Requirement 4.1 needs the Round_Host to accept Start with no human Phones. The current test always has one human. The implementer must confirm this on the first run. If the host refuses, the design changes and the requirement needs updating.
- **Optional `phantomJumps` dependency on the Round_Host (requirement conflict).** The Round_Host schedules Phantom jumps itself via `schedulePhantomJumps`. Requirement 4.5 needs a LOST round with no Phantom jumps, and the host has no way to turn them off. The design adds one optional dependency, default `schedulePhantomJumps`, which the LOST test overrides with an empty schedule. Default behaviour does not change. This touches a file the requirements say stays unchanged, so it needs the user's confirmation.
- **Play_Again is tested once.** Only the LOST test checks the Play_Again path, as in the requirements.
- **Steering: old Game 2 bullets removed.** They describe a hidden-role game that is not part of Ghost Run.
- **`tests/imports.test.ts` fixtures unchanged.** Its `the-possessed` strings are test inputs, not docs. The brief limits this item to docs and steering.
- **README not changed.** It holds no "possessed" text, so no edit is needed.
- **Determinism uses the seed.** The seed is reused from the existing test, so two runs match.
