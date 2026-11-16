# Design Document: spirit-board

## Overview

Changed by spirit-board-look — see its design.md.

This design covers Game 1, Spirit Board, in `games/spirit-board/`, plus the small shell, server and kit changes the requirements list: two game pages, a Screen_Shell and a Phone_Shell split out of the kit demo clients, two more server redirects, and the move of the Phantom class to `kit/phantoms/phantom.ts`.

It builds on the lobby-sync design (`.kiro/specs/lobby-sync/design.md`) and the controller design (`.kiro/specs/controller/design.md`). Nothing in `kit/lobby/`, `kit/sync/`, `kit/inputs/` or `kit/outputs/` changes. The game only uses the existing Screen_Link calls (`onInput`, `onEvent`, `onPlayers`, `onStatus`, `sendPrivate`, `broadcast`, `lock`, `unlock`, `kick`), the existing Phone_Link calls (`on`, `setInput`, `sendEvent`), the kit inputs and outputs, and the Phantom class as it is.

Main decisions:

- **Three layers in the Game_Folder.** `rules.ts` (with its helpers `board.ts`, `clues.ts`, `names.ts`, `random.ts`, `constants.ts`) is pure. `round-host.ts` connects the Rules to a Screen_Link with an injected clock, scheduler and random source, and runs in Node. `screen.ts` and `phone.ts` are the only files that touch the DOM, timers and Web Audio.
- **Random values are one seed per Round.** `startRound` takes a 32-bit seed. The Round_State carries the state of a small seeded generator (mulberry32), and every later draw (Drift, Medium_Signal gaps, new Clue_Sets) takes it from there and stores the next state. The same arguments always give the same result (Requirement 13.1), and a test fixes a whole Round with one number.
- **The Round_Host steps the Rules on a fixed 20 ms tick**, separate from drawing. The Game_Screen draws on `requestAnimationFrame` from the Round_Host's latest state and smooths the Pointer (`realtime.md`, "Screen side").
- **Page entries without URL rewrites.** The two HTML pages live at `clients/spirit-board/index.html` and `clients/spirit-board/phone/index.html`, so Vite serves them at `/spirit-board/` and `/spirit-board/phone/` in dev and builds them to `dist/spirit-board/…`, which the existing static file code already serves. Their start scripts live in `clients/screen/` and `clients/phone/`, next to the shell parts they pass in.
- **Phantoms stay dumb.** The Phantom_Bot is a pure function of received payloads, the time and random numbers. A small driver reads new entries of `Phantom.privates` on each Round_Host tick and calls `Phantom.shake()` / `Phantom.tap()`. No new Phantom API is needed.

### Values chosen in design

Changed by spirit-board-look — see its design.md.

The requirements leave these values to design. All are named constants in `games/spirit-board/constants.ts` (or the file named), so tuning changes one line.

| Value | Choice | Why |
|---|---|---|
| Board size | 1000 × 600 Board units, origin top-left, y grows down | Round numbers; the Screen scales the Board to fit. y down matches the Tilt_Value sign (`y` > 0 moves down, Requirement 4.2). |
| Letter_Fields | 60 × 80 rectangles in 2 rows of 13. Row 1 A–M, row 2 N–Z. Column `c` (0–12) has its centre at x = 80 + 70·c. Row 1 spans y 70–150, row 2 spans y 170–250. | 10 units between columns and 20 between rows, so no two fields touch (Glossary). Two rows of 13 give the Clue_Phrase_List simple, exact zones. |
| YES / NO fields | YES: x 40–180, y 480–560. NO: x 820–960, y 480–560 | Decoration only. Kept far from the letters and from the centre. |
| Pointer start position | Board centre (500, 300) | Below row 2 (ends at y 250) and above YES/NO (start at y 480), so it is inside no field (Requirement 4.8). |
| Tilt dead zone | 4° | Holding a phone "flat" still reads a few degrees. |
| Full-speed angle | 30° | Comfortable to hold; larger tilts make the screen hard to see. |
| Pointer maximum speed | 0.4 units/ms | Crossing the 840-unit letter span takes about 2.1 s at full tilt. |
| Guide speed curve | 0 up to 4°, then `MAX × (size − 4) / 26`, capped at `MAX` from 30° | Linear, so it rises strictly between the two angles (Requirement 4.2). |
| Drift speed | 0.03 units/ms (7.5 % of the maximum) | Requirement 4.3 allows up to 50 %. At 0.03 the Pointer drifts about half a field width during a 2 s hold, so the Guide has to correct, and a tilt of 7° cancels it. |
| Drift change interval | 4000 ms, new direction drawn uniformly from 0–2π | Slow enough to read and fight; it never stops. |
| Number of Dark_Letters | 6 | About a quarter of the board. With 4–6 letter names, most Rounds need the Medium at least once. |
| Medium_Signal gap range | 6000–12000 ms, uniform | Two to four signals a minute. A missed signal costs nothing (Requirement 7.4), so a long gap only slows the team. |
| Fake_Clue chance and timing | Chance 0.5 per Clue_Set; added at made-time + 5000–15000 ms, uniform; before or after the Real_Clue with chance 0.5 | Late enough that the Seer has already read the Real_Clue, so the new line is noticeable. |
| Clue_Phrase_List | Zone clues `"<row>, <part>"` with row `top row` / `bottom row` and part `far left` (columns 1–3), `left of centre` (4–6), `dead centre` (7), `right of centre` (8–10), `far right` (11–13); and neighbour clues `"beside the <L>"` for each letter L | Every clue maps to 1–3 letters by Board position only (Requirement 6.7). The longest text, `bottom row, right of centre`, has 27 characters (limit 40). |
| Name_List | AGNES, EDGAR, EDITH, ELIAS, HELENA, ISOLDE, MARA, MORWEN, OTTO, SILAS, URSULA, VIOLET | 4–6 letters A–Z. OTTO has a double letter, so the "leave and come back" rule (Requirement 5.4) is played and tested. |
| Phantom_Bot Medium | Delay 300–1500 ms, uniform; miss chance 0.15 | Under the 2964 ms bound of Requirement 12.4, with room for a 20 ms tick and timer jitter. Some misses keep solo play honest. |
| Phantom_Bot Keeper | Delay 30–150 ms, uniform; miss chance 0.05 | Under the 314 ms bound of Requirement 12.5 even when the cue is detected one 20 ms tick late. About one missed Beat in 20 costs 1 s each. |
| Round_Host tick (`HOST_TICK_MS`) | 20 ms | 50 steps per second, faster than the 30 Hz tilt. A Lock lands within 20 ms of the 2000 ms hold. |
| Pointer smoothing | Each frame the drawn Pointer moves 30 % of the remaining distance toward the Rules' position | Never jumps and never overshoots (Requirement 4.6). At 60 fps it reaches 95 % in about 140 ms. |
| Random generator | mulberry32 over a 32-bit state stored in the Round_State | Tiny, pure, good enough for a game. Seeds come from the caller (`Math.random` on the Screen, fixed numbers in tests). |
| Page background | `#07060a` | Relative luminance about 0.002 (limit 0.05, [WCAG 2.1 definition](https://www.w3.org/TR/WCAG21/#dfn-relative-luminance)). |
| Phone heart pulse | Scale 1.25 and brighter for 250 ms, CSS transition | Ends well before the next Beat (Requirement 10.4). |
| Candle_Flicker, wrong flash, jump scare | 300 ms, 500 ms, 2000 ms (the Tunable_Constants) | As the requirements give them. |
| Clue_Blink | `CLUE_BLINK_MS` = 600 ms, one CSS animation iteration on the whole Clue list: brightness 1 → 1.8 → 1 | One brightness change, applied alike to every Clue, so the text stays readable (it gets brighter, never dimmer). Different from the Fake_Tell, which is a per-line flicker on Fake_Clues only (Requirements 6.15, 6.16). |
| Cost_Text | `COST_TEXT_MS` = 1200 ms, drawn above the Candle | Long enough to read "−10 s" at a glance, shorter than the 2000 ms jump scare (Requirements 8.17, 8.18). |
| Screen sounds | `HEART_SOUND` (triangle 55 Hz, 5 ms attack, 180 ms release), `WRONG_SOUND` (triangle 110 Hz, 5 ms, 250 ms), `SCARE_SOUNDS` (sine 90 Hz and triangle 233 Hz together, 2 ms attack, 1500 ms release) | Built from the kit `SoundSpec`, played through the kit `AudioOut`. Art and sound polish is out of scope. |
| Jump scare image | A pale face drawn on a full-page canvas (two black eyes, open mouth) | No asset pipeline needed now. Replaced by real art in polish. |

## Architecture

### Runtime view

```mermaid
flowchart LR
  subgraph Screen["Game_Screen page /spirit-board/"]
    SE["clients/screen/spirit-board.ts<br/>(Page_Entry)"] --> SS["clients/screen/shell.ts<br/>Screen_Shell"]
    SE --> GS["games/spirit-board/screen.ts"]
    GS --> RH["round-host.ts"]
    RH --> R["rules.ts (pure)"]
    RH --> PB["phantom-bot.ts (pure)"]
    RH --> PH["kit/phantoms/phantom.ts<br/>(solo seats)"]
    GS --> DR["board-draw.ts, screen-fx.ts<br/>rAF drawing, Screen sounds"]
    SS --> SL["kit Screen_Link"]
    RH --> SL
  end
  subgraph Server["Server (relay unchanged)"]
    RL[relay]
  end
  subgraph Phone["Game_Phone page /spirit-board/phone/"]
    PE["clients/phone/spirit-board.ts<br/>(Page_Entry)"] --> PS["clients/phone/shell.ts<br/>Phone_Shell"]
    PE --> GP["games/spirit-board/phone.ts"]
    GP --> PV["phone-view.ts (pure)"]
    GP --> KI["kit inputs: Tilt, Shake, Tap<br/>kit Signal_Output"]
    PS --> PL["kit Phone_Link"]
    GP --> PL
  end
  SL <-- "private, broadcast, lock, unlock, kick / input, event, players" --> RL
  PL <-- "input, event / private, broadcast" --> RL
  PH <-- "same messages as a phone" --> RL
```

### Round flow

Changed by spirit-board-look — see its design.md.

```mermaid
sequenceDiagram
  participant H as Host (presses Start)
  participant S as Game_Screen
  participant RH as Round_Host
  participant P as Phantoms (solo seats)
  participant L as Screen_Link
  participant Ph as Game_Phones
  H->>S: Start (seat mode)
  S->>S: audio.unlock() (before any await)
  S->>RH: start(mode)
  alt Phantoms needed (Req 3.5)
    RH->>P: new Phantom, join(room, "Phantom N")
    loop every tick, up to 5000 ms
      RH->>RH: all Phantoms connected in Player list?
    end
  end
  RH->>RH: startRound(snapshot of humans, Phantom ids, mode, seed, now)
  RH->>L: lock()
  RH->>L: sendPrivate(roles [+ clues for the Seer]) to each Role_Holder
  RH->>L: sendPrivate(watch) to each Watcher
  loop every 20 ms tick while Playing
    RH->>RH: step(state, now, dt) → Call_Result
    RH->>L: Beat_Cue → Keeper, Medium_Signal → Medium, Clue_Set → Seer
    RH->>P: Phantom_Bot drivers poll (shake / tap)
  end
  Ph->>L: input (tilt), event (tap, shake, sync)
  L->>RH: applyTilt / applyEvent / State_Request reply
  RH->>L: broadcast {k:"phase", ph:"won"|"lost", name}
  H->>S: Play again
  S->>RH: playAgain()
  RH->>L: kick each own Phantom, unlock(), broadcast {k:"phase", ph:"lobby"}
```

### Round_Host states

```mermaid
stateDiagram-v2
  [*] --> Lobby: page load (unlock + Lobby broadcast on each "ready")
  Lobby --> Waiting: Start, Phantoms needed
  Lobby --> Playing: Start, no Phantoms needed (deal, lock)
  Waiting --> Playing: every Phantom connected (deal, lock)
  Waiting --> Lobby: 5000 ms passed (kick joined Phantoms, close all, show message)
  Playing --> Won: last letter locked
  Playing --> Lost: Candle_Time ≤ 0
  Won --> Lobby: Play again
  Lost --> Lobby: Play again (after the jump scare)
```

"Waiting" is a Round_Host flag, not a Phase. The Phase stays Lobby while Phantoms join, so State_Requests get the Lobby answer and a second Start press is ignored (Requirements 2.8, 12.7).

### File layout

New and changed files. `(pure)` marks a file the banned-API check of Requirement 13.2 scans.

```
games/spirit-board/
  game.yaml              Game_Spec_File (Requirement 14.4, 14.8)
  constants.ts   (pure)  Tunable_Constants and the design values above
  random.ts      (pure)  mulberry32: nextRandom, randomInt, pick, shuffle
  board.ts       (pure)  Board layout, fieldAt(), letterAt(), LETTER_FIELDS
  names.ts       (pure)  NAME_LIST
  clues.ts       (pure)  Clue_Phrase_List, makeRealClue(), makeFakeClue(), matchSet()
  rules.ts       (pure)  Round_State, dealRoles(), startRound(), step(), applyTilt(),
                         applyEvent(), playersChanged(), linkDown(), rolesOf(), clueSet(),
                         letterNumber()
  wire.ts        (pure)  payload builders and parsers for Round_Host ↔ Game_Phone
                         (the Seer's Clue_Set carries the Letter_Number)
  phantom-names.ts (pure) phantomNames()
  round-host.ts  (pure)  createRoundHost(): Rules ↔ Screen_Link, Phantom seats
  phantom-bot.ts (pure)  botReceive(), botDue(), createBotDriver()
  screen-fx.ts   (pure)  feedback timers for the Game_Screen (flash, flicker, scare, pulse,
                         Cost_Text) and the end texts
  phone-view.ts  (pure)  nextPhoneView(): which Phone_View to show, and whether a Clue_Blink starts
  look.ts                colours and CSS text for both pages (Fake_Tell and Clue_Blink classes)
  screen-sounds.ts       HEART_SOUND, WRONG_SOUND, SCARE_SOUNDS (SoundSpec data)
  board-draw.ts          canvas drawing of Board, Pointer, hold mark, Candle, Cost_Text, blanks,
                         end text, ghost, scare
  screen.ts              mountSpiritBoardScreen(): Round_Host + DOM + rAF + audio
  phone.ts               mountSpiritBoardPhone(): Phone_Views + kit inputs, Letter_Line, Clue_Blink
  test-arbitraries.ts    fast-check generators (test support)
  *.test.ts              unit and property tests next to each file
kit/phantoms/
  phantom.ts             moved from phantoms/phantom.ts; imports now "../sync/…", "../inputs/…"
  phantom.test.ts        moved from phantoms/phantom.test.ts
phantoms/                deleted
clients/
  spirit-board/
    index.html           Game_Screen page: title "Spirit Board", script /screen/spirit-board.ts
    phone/index.html     Game_Phone page: title "Spirit Board – phone", script /phone/spirit-board.ts
  screen/
    shell.ts             new: Screen_Shell (link, status line, retry, room view, Player list)
    main.ts              changed: kit demo built on shell.ts plus New room, Delay_Stats_Panel, debug
    room-view.ts         changed: joinUrl() and the room state take a phone path
    room-view.test.ts    changed: one case for "/spirit-board/phone/"
    spirit-board.ts      new: Game_Screen Page_Entry
  phone/
    shell.ts             new: Phone_Shell (start tap, join form, reconnect and end views, outputs)
    main.ts              changed: kit demo built on shell.ts plus the Demo_Controller
    spirit-board.ts      new: Game_Phone Page_Entry
server/
  static-files.ts        changed: redirects /spirit-board and /spirit-board/phone
  static-files.test.ts   changed
vite.config.ts           changed: two more build inputs
tsconfig.json            changed: "phantoms" removed from include
tests/
  helpers/test-server.ts changed: Phantom import path
  helpers/spirit-board-driver.ts  new: lock-step clock, scheduler and bot polling for game tests
  spirit-board-win.test.ts        new: Requirement 13.4
  spirit-board-lose.test.ts       new: Requirement 13.5
  spirit-board-rejoin.test.ts     new: Requirement 13.6
  spirit-board-files.test.ts      new: Requirements 1.4, 1.7, 13.2, 14.3–14.5, 14.8, 14.9 as text checks
  imports.test.ts        changed: kit/phantoms and games rules (below)
  *.test.ts              changed: Phantom import path only
```

### Dependency rules

`tests/imports.test.ts` changes as follows. Everything else in its table stays.

| Folder | May import | Change |
|---|---|---|
| `kit/phantoms/` | `kit/sync/`, the Pure_Controller_Files, `kit/phantoms/` | Was the `phantoms/` rule. `kit/` still never imports outside `kit/`. |
| `games/spirit-board/` (non-test) | `kit/lobby/`, `kit/sync/`, `kit/inputs/`, `kit/outputs/`, `kit/phantoms/`, its own folder; no package, no `node:` module | Requirement 14.1. Today's rule allows all of `kit/`; it is narrowed to these five folders. |
| `games/spirit-board/*.test.ts`, `test-arbitraries.ts` | the above plus `vitest` and `fast-check` | Requirement 14.6. Tests that need `node:fs` live in `tests/`. |
| `clients/` | `kit/` except `kit/phantoms/`, its own area, `uqr`; from `games/` only `games/spirit-board/screen.ts` in `clients/screen/spirit-board.ts` and `games/spirit-board/phone.ts` in `clients/phone/spirit-board.ts` | Requirement 14.2. Today's rule allows any non-`rules.ts` game file from any client file. |
| `kit/`, `server/` | no path inside `games/` | Unchanged; already enforced. |

The "finds a reasonable set of files" check lists `kit/phantoms/` instead of `phantoms/`, and the fake-import cases that use `phantoms/a.ts` move to `kit/phantoms/a.ts`. The existing fake case `clients/phone/a.ts → games/spirit-board/phone.ts` becomes a violation, and a new case shows that `clients/phone/spirit-board.ts → games/spirit-board/phone.ts` is allowed.

## Components and Interfaces

All code follows `tech.md`: no enums, namespaces or parameter properties; string unions and plain objects; `import type` for types; relative imports end in `.ts`. `Ms`, `Cancel`, `Json` and `PlayerId` come from `kit/sync/messages.ts`.

The pure files must not contain the banned words of Requirement 13.2 in code, and the check matches whole words, including property names. So no field or variable is called `window`, `document`, `navigator`, `fetch` or `crypto`: the Shake_Window is `shake.open`, not `shake.window`.

### constants.ts (pure)

```ts
export const LOCK_HOLD_MS = 2000;
export const CANDLE_START_MS = 180_000;
export const BURN_RATE = 1;               // ms of Candle_Time per ms of Screen time
export const BEAT_INTERVAL_MS = 1000;
export const BEAT_EARLY_MS = 150;
export const BEAT_LATE_MS = 350;
export const MISS_COST_MS = 1000;
export const OFF_BEAT_COST_MS = 1000;
export const WRONG_LOCK_COST_MS = 10_000;
export const SHAKE_WINDOW_MS = 3000;
export const LIGHT_TIME_MS = 5000;
export const OFF_FLASH_COST_MS = 1000;
export const CLUE_MAX_MATCHES = 3;
export const CLUE_MAX_LENGTH = 40;
export const JUMP_SCARE_MS = 2000;
export const WRONG_FLASH_MS = 500;
export const CANDLE_FLICKER_MS = 300;
export const CLUE_BLINK_MS = 600;
export const COST_TEXT_MS = 1200;
// Design values (table above)
export const TILT_DEAD_ZONE = 4;
export const TILT_FULL_SPEED = 30;
export const POINTER_MAX_SPEED = 0.4;     // Board units per ms
export const DRIFT_SPEED = 0.03;          // ≤ 0.5 × POINTER_MAX_SPEED
export const DRIFT_CHANGE_MS = 4000;
export const DARK_LETTER_COUNT = 6;
export const SIGNAL_GAP_MS = { min: 6000, max: 12_000 };
export const FAKE_CLUE_CHANCE = 0.5;
export const FAKE_CLUE_DELAY_MS = { min: 5000, max: 15_000 };
export const HOST_TICK_MS = 20;
export const MAX_STEP_MS = 100;           // longest gap the Round_Host passes to one `step` call
export const PHANTOM_JOIN_LIMIT_MS = 5000;
export const BOT_MEDIUM = { delay: { min: 300, max: 1500 }, miss: 0.15 };
export const BOT_KEEPER = { delay: { min: 30, max: 150 }, miss: 0.05 };
export const POINTER_SMOOTHING = 0.3;
```

### random.ts (pure)

```ts
export type Rng = number;                     // uint32 generator state
export function seedRng(seed: number): Rng;   // any number → uint32 (non-finite → 0)
export function nextRandom(r: Rng): { value: number; rng: Rng };   // value in [0, 1)
export function randomInt(r: Rng, n: number): { value: number; rng: Rng };          // 0..n-1
export function randomRange(r: Rng, min: number, max: number): { value: number; rng: Rng };
export function shuffle<T>(r: Rng, xs: readonly T[]): { value: T[]; rng: Rng };    // Fisher–Yates, new array
```

### board.ts (pure)

```ts
export const BOARD_W = 1000;
export const BOARD_H = 600;
export const POINTER_START = { x: 500, y: 300 };
export type Rect = { x0: number; y0: number; x1: number; y1: number };     // edges included
export type FieldId = string;               // "A".."Z", "YES", "NO"
export const FIELDS: readonly { id: FieldId; rect: Rect; row: 0 | 1 | null; col: number | null }[];
export function fieldAt(p: { x: number; y: number }): FieldId | null;      // edges included
export function letterAt(p: { x: number; y: number }): string | null;      // null for YES, NO, outside
export function letterPos(letter: string): { row: 0 | 1; col: number };    // col 0–12
```

`board.test.ts` checks that no two fields overlap or touch, that `POINTER_START` is in no field, and that every letter A–Z has exactly one field.

### names.ts (pure)

`export const NAME_LIST: readonly string[]` with the 12 names of the table.

### clues.ts (pure)

```ts
export type Clue = { text: string; letters: readonly string[] };   // letters sorted A→Z
export const ROW_WORDS = ["top row", "bottom row"] as const;
export const PART_WORDS = ["far left", "left of centre", "dead centre", "right of centre", "far right"] as const;
export const PART_COLUMNS: readonly (readonly number[])[];   // [[0,1,2],[3,4,5],[6],[7,8,9],[10,11,12]]
export const NEIGHBOUR_WORDS = "beside the ";                // + one letter

export function allClues(): readonly Clue[];                  // the 10 zone clues and 26 neighbour clues
export function matchSet(text: string): readonly string[] | null;   // from the text and board.ts only
export function makeRealClue(letter: string, rng: Rng): { clue: Clue; rng: Rng };
export function makeFakeClue(letter: string, real: Clue, rng: Rng): { clue: Clue; rng: Rng };
```

- `matchSet("top row, far left")` is `["A","B","C"]`. `matchSet("beside the G")` is the letters directly left and right of G in its row, `["F","H"]`; `"beside the A"` is `["B"]`. Any other text gives `null`.
- `makeRealClue(L)`: with chance 0.5 the zone clue whose part holds L's column; otherwise a neighbour clue `beside the X` for a random X next to L in its row. Both contain L.
- `makeFakeClue(L, real)`: a random clue from `allClues()` whose letters leave out L and whose text differs from `real.text`. Such a clue always exists (a zone clue of the other row).
- `allClues()` builds each `letters` with `matchSet`, so the stored Match_Set and the text cannot disagree.

### rules.ts (pure)

```ts
export type Role = "guide" | "seer" | "medium" | "keeper";
export const ROLES: readonly Role[] = ["guide", "seer", "medium", "keeper"];   // also the Role_View order
export type Phase = "lobby" | "playing" | "won" | "lost";
export type SeatMode = "share" | "fill";
export type Seat = { id: PlayerId; slot: number };
export type Holders = Readonly<Record<Role, PlayerId | null>>;   // null: unheld (Requirement 11.10)

export function phantomsNeeded(humans: number, mode: SeatMode): 0 | 1 | 2;
export function dealRoles(humans: readonly Seat[], phantoms: readonly PlayerId[], mode: SeatMode, rng: Rng):
  { holders: Holders; rng: Rng } | null;
export function startRound(a: {
  humans: readonly Seat[]; phantoms: readonly PlayerId[]; mode: SeatMode; seed: number; now: Ms;
}): { ok: true; state: RoundState } | { ok: false; why: "no-players" | "phantom-count" };
export function step(s: RoundState, now: Ms, stepMs: number): CallResult;
export function applyTilt(s: RoundState, from: PlayerId, v: unknown): RoundState;
export function applyEvent(s: RoundState, from: PlayerId, ev: InputEvent, now: Ms): CallResult;
export function playersChanged(s: RoundState, list: readonly { id: PlayerId; st: string }[]): RoundState;
export function linkDown(s: RoundState): RoundState;            // Guide tilt → [0, 0] (Requirement 4.10)
export function rolesOf(s: RoundState, id: PlayerId): Role[];   // in ROLES order
export function clueSet(s: RoundState): readonly ShownClue[];   // the current Clue_Set in order
export type LetterNumber = { n: number; m: number };
export function letterNumber(s: RoundState): LetterNumber;      // { n: spelled.length + 1, m: name.length }
export function guideVelocity(tilt: readonly [number, number]): { x: number; y: number };   // units/ms
export function nextLetter(s: RoundState): string | null;
```

Every function returns a new object when something changes, the same object when nothing does, and never changes its arguments. Every function except `startRound` returns its input unchanged when `s.phase` is not `"playing"` (Requirement 9.8).

**Dealing (`dealRoles`).** `humans` are sorted by Slot first. `phantoms` must have exactly `phantomsNeeded(humans.length, mode)` entries, otherwise the result is `null` (and `startRound` returns `"phantom-count"`).

| Humans | Seat_Mode | Deal |
|---|---|---|
| 0 | any | `null` → `startRound` returns `{ ok: false, why: "no-players" }` (Requirement 3.11) |
| 1 | any | human: Guide + Seer; `phantoms[0]`: Medium; `phantoms[1]`: Keeper |
| 2 | share | shuffle humans; h0: Guide + Seer; h1: Medium + Keeper |
| 2 | fill | shuffle humans; h0: Guide; h1: Seer; Phantoms: Medium, Keeper |
| 3 | share | shuffle humans; h0: Medium + Keeper; h1: Guide; h2: Seer (no draw of the pair: Medium and Keeper always stay together) |
| 3 | fill | shuffle humans; h0: Guide; h1: Seer; h2: Medium or Keeper (drawn); the one Phantom: the other |
| 4–8 | any | the 4 lowest Slots; shuffle them; one Role each in `ROLES` order; others hold nothing |

The Role_Pairs are Guide + Seer and Medium + Keeper. Guide and Seer share a holder only with 1 human, or with 2 humans in "share" (Requirement 3.13); in every other row they have different holders. The shuffle of the humans is the only random draw of a "share" deal.

**`startRound`.** Seeds the generator, deals, draws the Ghost_Name from `NAME_LIST`, draws the Dark_Letters (one random letter of the Ghost_Name, then 5 more from the other 25 letters), sets `litUntil = now`, `candle = CANDLE_START_MS`, `pointer = POINTER_START`, `tilt = [0, 0]`, draws the first Drift direction and the first Medium_Signal time (`now + gap`), and makes the first Clue_Set.

**`letterNumber(s)`** returns `{ n: s.spelled.length + 1, m: s.name.length }` (Requirement 6.12). It reads two existing Round_State fields, so the Round_State and the `Report` get no new field. While the Phase is Playing, `spelled` is shorter than `name`, so `1 ≤ n ≤ m` and `4 ≤ m ≤ 6` (the Name_List holds only 4–6 letter names). It changes exactly when `spelled` grows, which is also when a new Clue_Set is made (Requirement 6.8), so a Clue_Set and its Letter_Number never get out of step.

**`step(s, now, stepMs)`** runs these parts in this order, all in one call:

1. `dt` = `stepMs` if finite and > 0, else 0 (Requirement 4.7).
2. Drift: when `now ≥ drift.nextAt`, draw a new angle and set `nextAt = now + DRIFT_CHANGE_MS`.
3. Move: `p' = clamp(p + (guideVelocity(tilt) + DRIFT_SPEED·(cos a, sin a)) · dt)` to `[0, BOARD_W] × [0, BOARD_H]`.
4. Hold and Lock at `p'` and `now`:
   - `f = letterAt(p')`. `blocked` is kept only while `f === blocked`, else it becomes `null`.
   - If `f` is a letter, `f !== blocked`, and `f` is a Lockable_Letter at `now` (not dark, or `now < litUntil`): `ms = (hold.letter === f ? hold.ms : 0) + dt`. If `ms ≥ LOCK_HOLD_MS`, Lock `f`, set `blocked = f` and `hold = { letter: null, ms: 0 }`. Otherwise `hold = { letter: f, ms }`.
   - Otherwise `hold = { letter: null, ms: 0 }`.
   - A correct Lock appends to `spelled`. If the name is not complete, it makes a new Clue_Set at `now` (`report.cluesChanged = true`). A wrong Lock subtracts `WRONG_LOCK_COST_MS` and sets `report.wrongLock`.
5. Burn: `candle -= BURN_RATE · dt`.
6. Beats, with `rel = now − startedAt`:
   - Cue: `k = floor(rel / BEAT_INTERVAL_MS)`. If `k ≥ 1` and `k > beats.cued`: `report.beat = k`, `beats.cued = k` (one cue, for the latest Beat; Requirement 8.9).
   - Misses: every Beat `j` with `beats.judged < j` and `j·1000 + 350 < rel` is judged. If `j` is in `beats.kept` it is removed from there; otherwise `missed += 1` and `candle -= MISS_COST_MS`. Then `beats.judged` is the last such `j`.
7. Shake_Window: if `shake.open !== null` and `now > shake.open.end`, close it and set `shake.nextAt = shake.open.end + gap`. Then, if no window is open and `now ≥ shake.nextAt`, open `{ start: now, end: now + SHAKE_WINDOW_MS }` and set `report.signal = true`.
8. Fake_Clue: if the current Clue_Set has a pending Fake_Clue and `now ≥ fakeAt`, show it (`report.cluesChanged = true`).
9. End: if `spelled === name`, Phase Won; else if `candle ≤ 0`, Phase Lost. Won is checked first, so a Round that does both in one call is Won (Requirement 9.3). `report.ended` is set when the Phase changes.

**`applyTilt(s, from, v)`.** Changes only `tilt`, and only when `from === holders.guide` and `v` is an array of exactly two whole numbers in −90..90 (Requirements 4.1, 4.5, 4.9).

**`applyEvent(s, from, ev, now)`.** `ev` comes from the kit `parseEvent`. Votes change nothing.

- Tap from `holders.keeper` (others change nothing, Requirement 8.7): with `rel = now − startedAt` and `k = floor((rel + 150) / 1000)`, the tap falls in Beat k's window when `k ≥ 1`, `rel ≤ 1000k + 350` and `k > beats.judged`. In that window, if `k` is not in `beats.kept`, the tap is an On_Beat_Tap and `k` is added to `kept`; if `k` is already in `kept`, the tap is an Extra_Tap: the state is returned unchanged, nothing is subtracted and `report.offBeat` stays 0 (Requirement 8.16). Only a tap outside every window (including `rel < 850`) is an Off_Beat_Tap: `offBeat += 1`, `candle -= OFF_BEAT_COST_MS`, `report.offBeat = 1`. The windows are 500 ms long every 1000 ms, so `k` is the only Beat whose window can hold `rel`.
- Shake from `holders.medium` (others change nothing, Requirement 7.7): if a window is open and `now ≤ open.end`, set `litUntil = now + LIGHT_TIME_MS`, close the window and set `shake.nextAt = now + gap`. Else, if `now < litUntil`, nothing changes (Requirement 7.10). Else it is an Off_Flash_Shake: `candle -= OFF_FLASH_COST_MS`, `report.offFlash = 1`.
- Then the End check of step 9 (a cost can end the Round, Requirement 9.2).

A shake that arrives after `open.end` but before the next step closed the window counts as outside the window. That matches the definition (the window ends at `start + SHAKE_WINDOW_MS`).

**`playersChanged(s, list)`.** For each Role whose holder is not in `list`, the holder becomes `null` (Requirement 11.10). If the Guide's holder is missing or not `"connected"`, `tilt = [0, 0]` (Requirement 4.10). A dropped holder keeps its Roles (Requirement 11.5).

### wire.ts (pure)

Changed by spirit-board-look — see its design.md.

Payload builders and one parser per direction. Parsers never throw and accept only the exact shapes below. The `k` values are kebab-case and do not clash with the kit's `signal`, `vote-open`, `vote-close`, `tap`, `shake` and `vote`.

```ts
export type WireClue = { t: string; f?: 1 };        // f: 1 marks a Fake_Clue (Requirement 6.3)
export type HostMsg =
  | { k: "roles"; r: Role[]; c?: WireClue[]; n?: number; m?: number }   // c, n and m together, only for a Seer
  | { k: "watch" }
  | { k: "clues"; c: WireClue[]; n: number; m: number }                 // n, m: the Letter_Number
  | { k: "beat" }                                    // Beat_Cue
  | { k: "signal" }                                  // Medium_Signal = kit signalCommand()
  | { k: "phase"; ph: "lobby" }
  | { k: "phase"; ph: "won" | "lost"; name: string };
export type PhoneMsg = { k: "sync" };                // State_Request

export function rolesMsg(r: readonly Role[], seer?: { clues: readonly ShownClue[]; ln: LetterNumber }): HostMsg;
export function cluesMsg(clues: readonly ShownClue[], ln: LetterNumber): HostMsg;
export function parseHostMsg(p: unknown): HostMsg | null;
export function isStateRequest(p: unknown): boolean;
```

- `rolesMsg` adds `c`, `n` and `m` only when `seer` is given. `cluesMsg` always carries `n` and `m`. `n` is `ln.n` and `m` is `ln.m`.
- `parseHostMsg` keeps its exact-shape style: a `roles` message has exactly the keys `k, r` or exactly `k, r, c, n, m`, and a `clues` message exactly `k, c, n, m`. For `roles`, the second shape is accepted exactly when `r` holds `"seer"`, so a Seer's message never lacks a Clue_Set and no other Player's message carries one. `n` and `m` must be whole numbers with `4 ≤ m ≤ 6` and `1 ≤ n ≤ m` (the Name_List and Requirement 6.12); a missing, fractional, non-numeric or out-of-range value makes the whole message unreadable (`null`), and the phone then ignores it (Requirement 10.11).

Role and Phase values are short strings rather than numbers. They go out a few times per Round, so readability wins over the few bytes `realtime.md` asks to save on high-rate messages.

### phantom-names.ts (pure)

Changed by spirit-board-look — see its design.md.

`phantomNames(list: readonly { name: string }[], count: number): string[]` returns `count` names "Phantom N", each with the lowest N ≥ 1 not used by `list` or by an earlier name in the result, compared case-insensitively.

### round-host.ts (pure)

Changed by spirit-board-look — see its design.md.

```ts
export type HostLink = Pick<ScreenLink,
  "onInput" | "onEvent" | "onPlayers" | "onStatus" | "players" | "room" | "status" |
  "sendPrivate" | "broadcast" | "lock" | "unlock" | "kick">;
export type PhantomSeat = Pick<Phantom, "join" | "close" | "id" | "privates" | "shake" | "tap">;
export type RoundHostDeps = {
  link: HostLink;
  now: () => Ms;
  every: (ms: Ms, fn: () => void) => Cancel;    // the kit Scheduler shape
  random: () => number;                         // [0, 1)
  newPhantom: () => PhantomSeat;
};
export type HostView = {
  phase: Phase;
  waiting: boolean;           // Phantoms of a Start press are joining
  joinFailed: boolean;        // Requirement 12.2 message, until the next Start press
  state: RoundState | null;   // null in Lobby
};
export type RoundHost = {
  start(mode: SeatMode): "started" | "waiting" | "ignored";
  playAgain(): void;
  humans(): readonly PlayerEntry[];      // connected Players that are not own Phantoms
  readonly view: HostView;
  onReport(fn: (r: Report, at: Ms) => void): Cancel;
  dispose(): void;
};
export function createRoundHost(deps: RoundHostDeps): RoundHost;
```

It imports `ScreenLink`, `PlayerEntry` and `Phantom` with `import type` only, so it holds no socket code. `screen.ts` passes `() => new Phantom({ url: wsUrl })`.

Behaviour:

- **Own Phantoms.** The Round_Host keeps a set of the Player_Ids of every Phantom it created, for the life of the page. Player_Ids are never reused (`kit/lobby/lobby.ts`), so `humans()` can always tell them apart.
- **Tick.** `every(HOST_TICK_MS, tick)` runs from creation to `dispose()`. While Waiting, a tick checks whether each Phantom's `id` shows `"connected"` in `link.players` (then deal) or whether `now() − pressedAt ≥ 5000` (then fail: kick the joined ones, close all, `joinFailed = true`). While Playing, a tick runs the Rules from `lastStep` up to `now()` in sub-steps of at most `MAX_STEP_MS` (100 ms) each, merges the sub-step reports into one report (see "Step length" below), sets `lastStep = now()`, acts on the merged report, and then polls the bot drivers. A gap of 0 or less runs no sub-step.
- **Step length.** The Round_Host never calls `step` with a gap longer than `MAX_STEP_MS`. A longer gap (a throttled tab, a laptop that wakes up) is split into steps of at most 100 ms, each with its own advancing `now`: with `t = lastStep`, it repeats `len = min(MAX_STEP_MS, now() − t)`, `t += len`, `step(state, t, len)` while `t < now()` and the Phase is Playing. So a letter can only lock if the Pointer really held it for the Lock_Hold, whatever the tab did. The sub-step reports of one tick are merged into one report for that tick:
  - `beat` is the latest Beat any sub-step reached, so the Round_Host sends exactly one Beat_Cue per tick (Requirement 8.9);
  - `signal` and `cluesChanged` are set if any sub-step set them;
  - `missed`, `offBeat` and `offFlash` are added up, and `wrongLock` is the last letter set, so every Missed_Beat is still charged and counted (Requirement 8.6);
  - `ended` stops the loop: no further sub-step runs after the Phase leaves Playing.
- **`start(mode)`.** Ignored unless the Phase is Lobby, not Waiting, `link.status === "ready"` and `link.room` is set. It takes a snapshot of `humans()` as Seats, sets `joinFailed = false`, and either deals at once or creates `phantomsNeeded(n, mode)` Phantoms with `phantomNames(link.players, need)` and calls `join(room.code, name)` on each.
- **Deal.** `startRound({ humans: snapshot, phantoms: ids, mode, seed: Math.floor(random() * 2**32), now })`. `random()` is in [0, 1), so the seed is always a whole number from 0 to 2³² − 1; a fraction is never passed to the seeded generator. On success: `lock()` once; Phase Playing; `lastStep = now`; one `sendPrivate(id, rolesMsg(rolesOf(id), seer ? { clues: clueSet(state), ln: letterNumber(state) } : undefined))` per Role_Holder, where `seer` is true only for the holder of the Seer Role (Requirements 6.13, 6.14); one `sendPrivate(id, { k: "watch" })` per other connected Player; one bot driver per own Phantom; then `playersChanged` with the current list, in case a snapshot human already left.
- **Acting on a Call_Result.** `beat` → `{ k: "beat" }` to the Keeper's holder; `signal` → `signalCommand()` to the Medium's holder; `cluesChanged` → `cluesMsg(clueSet(state), letterNumber(state))` to the Seer's holder, built from the Round_State after the tick's last sub-step, so the Clue_Set and its Letter_Number come from the same state (Requirement 6.3); `ended` → one broadcast `{ k: "phase", ph, name }`. When a report has `ended` set, the Round_Host sends no beat, signal or clues message from that report, only the one end broadcast (Requirement 9.9). An unheld Role gets nothing. The Letter_Number is sent only in these private messages to the Seer's holder and never in a broadcast (Requirement 6.14); the `phase` broadcasts carry none. Every non-empty report goes to `onReport` listeners with the time. `sendPrivate` results are ignored: "not sent" and later "player-away" notices are never retried (Requirements 8.13, 11.6).
- **`onInput`.** While Playing: `state = applyTilt(state, from, v)`.
- **`onEvent`.** A State_Request is answered at once with exactly one private message: Playing and holder → `rolesMsg` (with the current Clue_Set and Letter_Number for a Seer, built as in "Deal"; a holder without the Seer Role gets neither); Playing and no Role → `{ k: "watch" }`; Lobby (also while Waiting) → `{ k: "phase", ph: "lobby" }`; Won or Lost → `{ k: "phase", ph, name }` (Requirements 11.2–11.4). Otherwise `parseEvent(p)` and, while Playing, `applyEvent(state, from, ev, now())`, then act on the result.
- **`onPlayers`.** While Playing: `state = playersChanged(state, list)`.
- **`onStatus`.** `"ready"` while the Phase is Lobby → `unlock()` and broadcast `{ k: "phase", ph: "lobby" }` (Requirements 2.6, 11.7). Any other status while Playing → `state = linkDown(state)`.
- **`playAgain()`.** Only in Won or Lost: `kick(id)` for each own Phantom of the Round, `close()` each, drop the drivers, Phase Lobby, `state = null`, then `unlock()` and the Lobby broadcast.

### phantom-bot.ts (pure)

```ts
export type BotState = { roles: readonly Role[]; due: readonly { at: Ms; act: "shake" | "tap" }[] };
export const NEW_BOT: BotState;
export function botReceive(s: BotState, p: Json, now: Ms, r1: number, r2: number): BotState;
export function botDue(s: BotState, now: Ms): { state: BotState; acts: ("shake" | "tap")[] };
export function createBotDriver(ph: Pick<Phantom, "privates" | "shake" | "tap">, random: () => number):
  { poll(now: Ms): void };
```

- `botReceive` reads the payload with `parseHostMsg`. `roles` sets `roles`. A `phase` message clears `due`. A `signal` while `roles` holds Medium: with `r1 < BOT_MEDIUM.miss` nothing, else add `{ at: now + delay(r2), act: "shake" }`. A `beat` while `roles` holds Keeper: the same with `BOT_KEEPER`. Anything else changes nothing.
- `botDue` returns and removes every entry with `at ≤ now`.
- `createBotDriver` remembers how many `privates` it has read. `poll(now)` feeds each new one to `botReceive` with two `random()` values, then runs `botDue` and calls `ph.shake()` or `ph.tap()` per act. It never sends a State_Request (Requirement 12.9).

The driver sees a message at the first poll after it arrives, at most one tick later. The delay ranges keep the total under the bounds of Requirements 12.4 and 12.5.

### screen-fx.ts (pure)

Changed by spirit-board-look — see its design.md.

Turns reports and frame times into what to draw and play, so the timing rules are tested in Node.

```ts
export type Fx = { wrong: { letter: string; until: Ms } | null; flickerUntil: Ms; scareUntil: Ms;
                   pulsedBeat: number; pending: readonly Report[];
                   costText: { text: string; until: Ms } | null;   // the Cost_Text shown now, if any
                   roundAt: Ms | null };                   // `startedAt` of the Round the last frame saw
export function initialFx(): Fx;                           // nothing running, no Round seen (roundAt null)
export function costTextOf(r: Report): string | null;      // "−N s" for one Call_Result, or null
export function fxReport(fx: Fx, r: Report): Fx;          // queue; drained by the next frame
export function fxFrame(fx: Fx, now: Ms, state: RoundState | null):
  { fx: Fx; sounds: ("heart" | "wrong" | "scare")[]; heartPulse: boolean; resetPointer: boolean };
export function smoothToward(drawn: Vec, target: Vec): Vec;        // drawn + 0.3 · (target − drawn)
export function showSeatChoice(humans: number): boolean;           // true only for 2 or 3 (Requirement 2.10)
export function playAgainShown(phase: Phase, fx: Fx, now: Ms): boolean;   // Won, or Lost after the scare
export const WON_TEXT_PREFIX = "You found the spirit: ";
export const LOST_TEXT = "The candle died";
export function endText(phase: Phase, name: string, fx: Fx, now: Ms): string | null;
```

`resetPointer` is true on the first frame of a new Round (a `startedAt` different from `fx.roundAt`; the frame then stores it in `roundAt` and sets `pulsedBeat` to 0), so the drawn Pointer jumps to the start position once instead of being smoothed from the last Round (Requirement 4.8).

`fxFrame` drains the queue at the frame's time: a wrong Lock sets the red flash for 500 ms, one Candle_Flicker and the `"wrong"` sound; any `offBeat` or `missed` sets one Candle_Flicker with no sound; `ended: "lost"` sets `scareUntil = now + 2000` and the `"scare"` sound and drops the other feedback of that report (Requirements 5.13, 8.15, 9.5). While Playing, a frame whose `floor((now − startedAt) / 1000)` is above `pulsedBeat` sets `heartPulse` and the `"heart"` sound once (Requirement 8.12). It never reads `report.signal`, `shake` or `offFlash` (Requirements 7.11, 7.12, 7.13).

**Cost_Text.** `costTextOf(r)` is the one place that builds the text, from one report only: `total = (r.wrongLock !== null ? WRONG_LOCK_COST_MS : 0) + r.offBeat · OFF_BEAT_COST_MS + r.missed · MISS_COST_MS`. It returns `null` when `r.ended === "lost"` or `total` is 0, and otherwise `"−" + Math.round(total / 1000) + " s"`, with the real minus sign U+2212 (for example `"−10 s"`, `"−2 s"`; Requirements 8.17, 8.19). `offFlash`, `signal` and `beat` do not enter it, so an Off_Flash_Shake gives no Cost_Text (Requirement 7.13). Because the Rules already put the counts of each Call_Result into its `Report`, neither the Rules nor `Report` change. `fxFrame` handles each queued report like this, in order:

| Report | Effect on `fx.costText` |
|---|---|
| `costTextOf(r)` is a text | `{ text, until: now + COST_TEXT_MS }`. It replaces a Cost_Text that is still shown and restarts the time (Requirement 8.18). With several reports queued in one frame, the last one wins. |
| `ended: "lost"` | `null`. The jump scare covers the page and no Cost_Text shows for that call (Requirements 5.13, 8.15, 8.19). |
| any other report (total 0) | unchanged |

A frame clears `costText` once `now ≥ until`, and on the first frame of a new Round (`resetPointer`). `board-draw.ts` draws `fx.costText.text` above the Candle while it is not `null`. The Candle_Flicker and the "wrong" sound stay as listed above; the Cost_Text adds no sound.

**End texts.** `endText(phase, name, fx, now)` returns `WON_TEXT_PREFIX + name` while the Phase is Won, `LOST_TEXT` while the Phase is Lost and `now ≥ fx.scareUntil`, and `null` in every other case, so the text of a lost Round never shows during the jump scare (Requirements 9.4, 9.5). `board-draw.ts` draws the returned string, when not `null`, as one line of canvas text centred under the blanks row that shows the letters of the Ghost_Name (`fillText` with `textAlign = "center"`), and draws no other end text.

### screen.ts, board-draw.ts, look.ts, screen-sounds.ts

Changed by spirit-board-look — see its design.md.

```ts
export type ScreenParts = {
  doc: Document; win: Window; app: HTMLElement;
  link: HostLink;
  lobby: { status: HTMLElement; room: HTMLElement; players: HTMLElement };   // filled by the Screen_Shell
  wsUrl: string;
  audio: AudioOut;
};
export function mountSpiritBoardScreen(parts: ScreenParts): { dispose(): void };
```

- Creates the Round_Host with `now: () => performance.now()`, `every` over `setInterval`, `random: Math.random` and the Phantom factory.
- **Lobby layer (DOM).** Title, task text "A spirit is here. Find its name before the candle dies.", the shell's room and Player list elements, the Seat_Mode radios (shown only with 2 or 3 humans; selection kept in a page variable, "share roles" first), the Start button (disabled with 0 humans), and the "The Phantoms could not join. Press Start to try again." line. The shell's status line stays at the top in every Phase.
- **Start handler.** Calls `parts.audio.unlock()` first, in a `try`, and ignores its promise (Requirements 2.4, 2.11). Then `host.start(selectedMode)`.
- **Game layer (canvas).** One `requestAnimationFrame` loop reads `host.view` and runs `fxFrame`. It draws the Board scaled to fit, Dark_Letters dimmed unless `now < litUntil`, the hold mark on `hold.letter` filled to `hold.ms / 2000`, the wrong flash, the blanks with the Spelled_Letters, the Candle with length `max(0, candle) / 180000` and flicker brightness, the Cost_Text above the Candle while `fx.costText` is set, the heart pulse, the smoothed Pointer (snapped to the start position on the first frame of a new Round, Requirement 4.8), and the ghost, the letters of the name and the `endText` line in Won, the scare canvas over the whole page, then the letters of the name and the `endText` line in Lost (the line only after the scare, as `endText` decides). It never draws Clue text or anything tied to a Player's Role, and hides the Player list while Playing.
- **Play again** button: shown in Won, and in Lost once `now ≥ scareUntil` (Requirement 9.10).
- Sounds: `audio.play(spec)` only when `audio.isRunning()`, in a `try`.
- `look.ts` holds `BACKGROUND = "#07060a"` and the CSS text, injected as one `<style>` element by each page module. The phone CSS has two separate classes for the Seer's clues: the Fake_Tell class on a single Fake_Clue item (a flicker of that line only), and `clue-blink` on the whole clue list, a keyframe animation of `filter: brightness(1)` → `brightness(1.8)` → `brightness(1)` that runs once for `CLUE_BLINK_MS` (the CSS text is built from the constant, so the two cannot disagree). The blink only brightens, so every Clue stays readable, and it has a different name, element and effect than the Fake_Tell (Requirement 6.16).

### phone-view.ts (pure) and phone.ts

Changed by spirit-board-look — see its design.md.

```ts
export type PhoneView =
  | { v: "waiting" }
  | { v: "roles"; roles: readonly Role[]; seer: SeerSet | null }   // seer: the shown Clue_Set, only while roles holds "seer"
  | { v: "watch" }
  | { v: "end"; res: "won" | "lost"; name: string };
export type SeerSet = { n: number; m: number; clues: readonly WireClue[] };   // Letter_Number and Clue_Set
export type PhoneStep = { view: PhoneView; rebuild: boolean; signal: boolean; pulse: boolean; blink: boolean };
export function nextPhoneView(view: PhoneView, ev: { e: "joined" } | { e: "private" | "broadcast"; p: Json }): PhoneStep;
export function clueSetsDiffer(shown: SeerSet | null, received: SeerSet): boolean;
```

`clueSetsDiffer` is the one decision of Requirements 6.15 and 6.17. It is `true` when nothing is shown (`shown === null`), when `n` or `m` differs, when the lists differ in length, or when any position differs in `t` or in the Fake mark (`f === 1` against no `f`); otherwise `false`. The Clue_Sets are compared by value, never by object identity. `blink` is `true` exactly when a Clue_Set arrives for a view that holds the Seer Role and `clueSetsDiffer(shown, received)` is true, where `shown` is the Clue_Set of the current view if it is a Role_View holding Seer, and `null` for every other view (Waiting_View, Watcher_View, End_View, or a Role_View without Seer). `blink` replaces the earlier `cluesChanged` flag: a Clue_Set that does not differ needs no new drawing, so "the Clue_Set changed" and "start a Clue_Blink" are the same event.

| Input | Result |
|---|---|
| `joined` | `waiting`, `rebuild`; the shown Clue_Set is gone, so the next Clue_Set blinks (Requirements 10.1, 6.15) |
| private `roles` while the view is a Role_View with the same Roles list | view kept, no `rebuild` (inputs and a running Clue_Blink stay as they are); a Seer's shown Clue_Set becomes the received one; `blink` = `clueSetsDiffer(shown, received)`, so a repeat of the same Roles and Clue_Set (State_Request reply, "screen back") gives no `blink` (10.9, 6.17) |
| any other private `roles` | `roles` with those Roles and the received Clue_Set (`seer: null` without the Seer Role), `rebuild`; `blink` when the Roles hold Seer and `clueSetsDiffer(shown of the old view, received)` (10.2, 6.15) |
| private `watch` | `watch`, `rebuild` (10.5) |
| private `clues` while `roles` holds Seer | same Roles, shown Clue_Set replaced by the received `n`, `m` and `c`, no `rebuild`; `blink` = `clueSetsDiffer(shown, received)`; an identical Clue_Set returns the same view with all flags false (10.10, 6.15, 6.17) |
| private `signal` while `roles` holds Medium | unchanged, `signal` (10.3) |
| private `beat` while `roles` holds Keeper | unchanged, `pulse` (10.4) |
| `phase` lobby (private or broadcast) | `waiting`, `rebuild` (10.7) |
| `phase` won / lost (private or broadcast) | `end`, `rebuild` (10.6) |
| anything else, including these messages in the wrong view or as a broadcast | unchanged, all flags false (10.11) |

```ts
export type PhoneParts = {
  doc: Document; win: Window;
  link: Pick<PhoneLink, "on" | "setInput" | "sendEvent">;
  view: HTMLElement;                       // the shell's joined section
  grants: { tilt: Grant; shake: Grant };   // from the page's one Start_Tap
  feedback: TapFeedback;
  signal: () => void;                      // shell: Signal_Output + Sound_Status update
  now: () => Ms; setTimer: Timer;
};
export function mountSpiritBoardPhone(parts: PhoneParts): { dispose(): void };
```

- Subscribes to `link.on`. On `joined` it sends one `{ k: "sync" }` (Requirement 11.1). On a `status` event `"connected"` that follows `"screen-away"` it sends one more (Requirement 11.9). Every other event goes through `nextPhoneView`.
- `rebuild` stops every running input first (`tilt.input.stop()`, `shake.input.stop()`, and the views' elements removed, which drops the heart button's listener), then renders the new view into `parts.view`. So at most one of each input runs (Requirements 10.9, 11.8). A step without `rebuild` leaves the inputs and the page alone, except for the Seer's Clue_Set when `blink` is set (below).
- The Role_View holds one block per held Role in `ROLES` order: the name, one sentence ("Tilt your phone to move the pointer.", "Say the clues out loud.", "Shake your phone when it flashes.", "Tap the heart with the heartbeat."), and the part: `mountTiltInput`; for the Seer the Letter_Line and the clue list; `mountShakeInput`; `mountTapInput` relabelled "♥". Clue texts are set with `textContent`; a Fake_Clue gets the flicker class (the Fake_Tell).
- **Letter_Line and Clue_Blink (Seer).** The Letter_Line is its own element above the clue list, with `textContent` set to `"Letter " + n + " of " + m` from the shown `SeerSet` (Requirements 6.4, 10.2). When `blink` is set without `rebuild`, `phone.ts` replaces the Letter_Line text and the clue items in place (removing every item of the earlier Clue_Set, Requirement 10.10). Whenever `blink` is set, it starts one Clue_Blink: it cancels the running blink timer if there is one, removes the `clue-blink` class from the clue list element, forces a reflow, adds the class again so the CSS animation restarts, and sets a timer for `CLUE_BLINK_MS` that removes the class (Requirement 6.16). The class is on the list element only, never on the Letter_Line and never on a single item, so every Clue blinks alike, and it adds or removes no Fake_Tell class. The blink timer and the "blink running" flag live in the phone's state, not in the DOM: a `rebuild` that keeps the Seer Role without `blink` puts the class back on the new list for the rest of the running blink, so a Clue_Set that does not differ leaves a running blink unchanged (Requirement 6.17).
- `signal` → `parts.signal()` in the handler (sound plus Flash, no vibration). `pulse` → adds the pulse class to the heart button for 250 ms (no sound, Flash or haptic).
- The phone's Role, clue and phase texts live here, so `clients/` holds no Role name (Requirement 14.3).

### game.yaml

Changed by spirit-board-look — see its design.md.

Plain YAML with the nine top-level keys of Requirement 14.4 at column 1, each once: `id: spirit-board`, `title: Spirit Board`, `players` (min 1, max 8, roles 4), `roles` (guide, seer, medium, keeper with one line each), `inputs` (guide: tilt, medium: shake, keeper: tap), `outputs` (medium: signal, keeper: heart pulse, seer: clue text), `screens` (game-screen, waiting, role, watcher, end), `win` (spelled letters equal the ghost name) and `lose` (candle time reaches 0 or less). No checker; the game-spec spec will add one.

### Screen_Shell: clients/screen/shell.ts

Changed by spirit-board-look — see its design.md.

The parts of today's `clients/screen/main.ts` that both pages need move here unchanged: the session store, `wsUrl`, the Screen_Link with its socket, timer and wake ports, the status texts and the room-lost banner, the "Try again" button, the room view, the Player list view, `pagehide` / `pageshow`, the `?new=1` handling and the first `start()`.

```ts
export type ScreenShell = {
  link: ScreenLink; wsUrl: string;
  status: HTMLElement;     // status line + "Try again"
  room: HTMLElement;       // Room_Code, QR code, warnings, "server full"
  players: HTMLElement;    // Player list
};
export function startScreenShell(opts: {
  doc: Document; win: Window;
  phonePath: string;                                // "/phone/" or "/spirit-board/phone/"
  playerExtra?: (p: PlayerEntry) => Node | null;    // the demo's debug "Signal" button
}): ScreenShell;
```

`room-view.ts`: `joinUrl(base, origin, code, phonePath = "/phone/")` and the `room` state gets an optional `phonePath`. The demo passes nothing, so its QR code is unchanged (Requirement 1.5).

`clients/screen/main.ts` keeps only the demo parts: it calls `startScreenShell({ phonePath: "/phone/", playerExtra })`, appends the shell elements in today's order, and adds the "New room" button, the Delay_Stats_Panel and the Debug_Controls as now.

`clients/screen/spirit-board.ts` (Page_Entry): creates the kit `AudioOut` for the page, calls `startScreenShell({ phonePath: "/spirit-board/phone/" })`, and passes the shell parts to `mountSpiritBoardScreen`. No "New room", no Delay_Stats_Panel, no D-key toggle (Requirement 1.10).

### Phone_Shell: clients/phone/shell.ts

Changed by spirit-board-look — see its design.md.

The parts of today's `clients/phone/main.ts` that both pages need move here unchanged: the token store, the Phone_Link, the AudioOut, Flash, haptics, the start / join / joining / reconnecting / ended views, the Away overlay, the Upright_Note, the grants lines, the Start_Tap handler with `keepWakeLock`, the `room` query parameter rejoin (Requirement 1.9), and `pagehide` / `pageshow`.

```ts
export type PhoneShellParts = {
  doc: Document; win: Window; link: PhoneLink; view: HTMLElement;
  grants: StartGrants; feedback: TapFeedback; soundStatus: SoundStatus;
  signal: () => void; now: () => Ms; setTimer: Timer;
};
export function startPhoneShell(opts: {
  doc: Document; win: Window;
  createGame: (parts: PhoneShellParts) => { dispose(): void };   // called once, after the Start_Tap
}): void;
```

The game is created after the Start_Tap and before the first join or rejoin, so it sees every `joined`. `signal()` runs the Signal_Output and applies `signal-not-running` to the Sound_Status, as `main.ts` does today.

`clients/phone/main.ts` keeps the demo: its `createGame` wraps today's Demo_Controller logic (create on `joined`, dispose on `joining`, `reconnecting` and `ended`, `delay` → `showDelay`, `private` / `broadcast` → `command`). `clients/phone/spirit-board.ts` passes `mountSpiritBoardPhone` as `createGame`. `PhoneShellParts` is a structural superset of the game's `PhoneParts`, so `games/` needs no type from `clients/`.

### Pages, Vite and the Server

Changed by spirit-board-look — see its design.md.

- `clients/spirit-board/index.html`: `<title>Spirit Board</title>`, `<body style="background:#07060a">`, `<div id="app">`, `<script type="module" src="/screen/spirit-board.ts">`. The phone page is the same with the title "Spirit Board – phone" and `/phone/spirit-board.ts`. Neither loads a stylesheet; the demo pages load none either (Requirement 1.7).
- `vite.config.ts`: two more `rolldownOptions.input` entries. Vite serves nested `index.html` files at their folder path in dev and keeps the folder structure in `dist/` ([Vite: Multi-Page App](https://vite.dev/guide/build.html#multi-page-app)), so `/spirit-board/` and `/spirit-board/phone/` need no middleware (Requirement 1.2).
- `server/static-files.ts`: the `/phone` redirect becomes a set of three exact paths, `/phone`, `/spirit-board` and `/spirit-board/phone`, each redirected with 301 to the path plus `/` and the query string unchanged (Requirement 1.6). The built pages are already served by the existing "path ending in `/` → `index.html`" rule, and their scripts by `/assets/` (Requirement 1.1).

### Phantom move: kit/phantoms/phantom.ts

`git mv phantoms/phantom.ts kit/phantoms/phantom.ts` and the same for its test. The imports change from `../kit/sync/…` and `../kit/inputs/…` to `../sync/…` and `../inputs/…`. The class itself does not change. Every importer (`tests/helpers/test-server.ts`, the `tests/*.test.ts` files that import it, and the new game files) uses the new path, `tsconfig.json` drops `"phantoms"` from `include`, and `tests/imports.test.ts` changes as in "Dependency rules" (Requirement 14.9).

## Data Models

### Round_State

```ts
export type Vec = { x: number; y: number };
export type ShownClue = { text: string; letters: readonly string[]; fake: boolean };
export type RoundState = {
  phase: "playing" | "won" | "lost";
  startedAt: Ms;                     // Round start = deal time
  rng: Rng;
  name: string;                      // Ghost_Name
  spelled: string;                   // Spelled_Letters (a prefix of name)
  dark: readonly string[];           // Dark_Letters, sorted
  litUntil: Ms;
  pointer: Vec;
  tilt: readonly [number, number];   // Guide's current tilt
  drift: { angle: number; nextAt: Ms };
  hold: { letter: string | null; ms: number };
  blocked: string | null;            // last locked letter, until the Pointer leaves its field
  candle: Ms;                        // Candle_Time
  beats: { cued: number; judged: number; kept: readonly number[]; missed: number; offBeat: number };
  shake: { open: { start: Ms; end: Ms } | null; nextAt: Ms; offFlash: number };
  clues: { real: Clue; fake: Clue | null; fakeAt: Ms | null; fakeFirst: boolean; fakeShown: boolean; madeAt: Ms };
  holders: Holders;
};
```

`clueSet(s)` is `[real]` until the Fake_Clue shows, then `[fake, real]` or `[real, fake]`. `letterNumber(s)` is `{ n: spelled.length + 1, m: name.length }`, computed on demand: the Round_State stores no Letter_Number. The totals `missed`, `offBeat` and `offFlash` are kept for tests and for nothing else.

### Call_Result

```ts
export type Report = {
  wrongLock: string | null;   // the letter of a wrong Lock in this call
  offBeat: number;            // Off_Beat_Taps judged in this call (0 or 1 for applyEvent; Extra_Taps not counted)
  missed: number;             // Missed_Beats counted in this call
  offFlash: number;           // Off_Flash_Shakes in this call
  beat: number | null;        // latest newly reached Beat → one Beat_Cue
  signal: boolean;            // a Medium_Signal is due now
  cluesChanged: boolean;
  ended: "won" | "lost" | null;
};
export type CallResult = { state: RoundState; report: Report };
```

### Payloads

Changed by spirit-board-look — see its design.md.

| Direction | Payload | When |
|---|---|---|
| Screen → one phone | `{ k: "roles", r: ["guide","seer"] }`; a Seer's message adds `c: [{ t: "top row, far left" }, { t: "beside the G", f: 1 }], n: 2, m: 5` (Letter_Number: the 2nd letter of a 5-letter name) | deal; State_Request while Playing |
| Screen → one phone | `{ k: "watch" }` | deal; State_Request from a Player with no Role |
| Screen → Seer | `{ k: "clues", c: [...], n: 3, m: 5 }` | Clue_Set replaced or Fake_Clue added |
| Screen → Keeper | `{ k: "beat" }` | Beat_Cue |
| Screen → Medium | `{ k: "signal" }` (kit Signal_Command) | Medium_Signal |
| Screen → one phone or all | `{ k: "phase", ph: "lobby" }` | Lobby broadcast; State_Request in Lobby |
| Screen → one phone or all | `{ k: "phase", ph: "won", name: "MARA" }` | end broadcast; State_Request in Won / Lost |
| Phone → Screen (event) | `{ k: "sync" }` | after each `joined` and each "screen back" |
| Phone → Screen (event) | `{ k: "tap" }`, `{ k: "shake" }` (kit) | Keeper, Medium |
| Phone → Screen (input) | `v: [x, y]` (kit Tilt_Value) | Guide, 30 Hz |

The largest payload, a Seer's `roles` with two clues and the Letter_Number, is under 150 bytes (limit 4096). The Letter_Number appears only in the two Seer rows; no broadcast and no message to another Player carries it (Requirement 6.14).

### Round_Host state

| Field | Type | Start |
|---|---|---|
| `phase` | `Phase` | `"lobby"` |
| `waiting` | `{ pressedAt: Ms; mode: SeatMode; snapshot: Seat[]; seats: PhantomSeat[] } \| null` | `null` |
| `joinFailed` | `boolean` | `false` |
| `state` | `RoundState \| null` | `null` |
| `lastStep` | `Ms` | — |
| `ownIds` | `Set<PlayerId>` (whole page) | empty |
| `seats` | the Round's Phantoms and their bot drivers | empty |

### Phone state

The current `PhoneView` (a Seer's view holds the shown `SeerSet`: `n`, `m` and the clues), the running inputs (`{ tilt?, shake?, heart? }`), the last link status (to spot "screen back"), the pulse timer, and the Clue_Blink timer with its running flag.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Several criteria are merged into one property where one check covers them all. "Any Round_State" means a state built by `startRound` and then changed by test code where the property says so (for example every letter dark and unlit, so that no Lock can happen). Rules properties run whole call sequences in memory, so 100 or more runs are cheap.

### Property 1: Dealing follows the seat table

*For any* list of 1 to 8 Seats with distinct Slots, either Seat_Mode, the matching number of Phantom ids and any seed, `dealRoles` gives every Role exactly one holder; with 5–8 humans the holders are exactly the 4 lowest Slots, one Role each; with 4 humans each human holds one Role; with 2 or 3 humans in "share" every Role goes to a human along the Role_Pairs (Guide and Seer; Medium and Keeper) as Requirement 3.4 states, and with 3 humans Medium and Keeper always go to the same human; with 1 human, or 2–3 in "fill", the human Roles and Phantom Roles are as Requirement 3.5 states; no Phantom holds Guide or Seer; Guide and Seer have the same holder exactly when there is 1 human or there are 2 humans in "share", and different holders in every other case; and the same arguments give a deep-equal result.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.9, 3.13**

### Property 2: A Round starts in the defined state

*For any* valid `startRound` arguments, the state has `phase` "playing", `startedAt = now`, `name` in `NAME_LIST`, exactly 6 distinct Dark_Letters with at least one letter of `name`, `litUntil ≤ now`, no open Shake_Window, `candle = 180000`, the Pointer at the Board centre, `tilt = [0, 0]`, an empty `spelled`, and a Clue_Set of exactly one Real_Clue that contains the first letter of `name`.

**Validates: Requirements 4.8, 5.9, 5.11, 6.1, 7.9, 8.1**

### Property 3: Guide movement is direction-true, monotone and frame-rate independent

*For any* Tilt_Value `[x, y]`, `guideVelocity` has the sign of `x` horizontally and of `y` vertically, speed 0 at or below 4°, speed `POINTER_MAX_SPEED` at or above 30°, and speed strictly rising in between. *For any* state with the Pointer far enough from every edge, a fixed tilt, a Drift direction that does not change during the test, a total time `T` and any split of `T` into step lengths, the Pointer ends at `p + (guideVelocity(tilt) + drift) · T` (within floating-point tolerance), and the Drift part of each step is at most `0.5 · POINTER_MAX_SPEED · dt`.

**Validates: Requirements 4.2, 4.3, 4.7**

### Property 4: The Pointer never leaves the Board

*For any* Round_State with the Pointer inside the Board, any Tilt_Value, any Drift angle and any step length (including 0, negative, NaN, Infinity and very large values), the Pointer after `step` lies in `[0, 1000] × [0, 600]`, edges included, and a step whose length counts as 0 leaves it unchanged.

**Validates: Requirements 4.4, 4.7**

### Property 5: Only a valid tilt from the Guide changes the tilt

*For any* Round_State, sender id and payload (valid Tilt_Values, wrong lengths, fractions, out-of-range numbers, strings, objects), `applyTilt` changes `tilt` exactly when the Phase is Playing, the sender is the Guide's holder and the payload is a Tilt_Value, sets it to that value when it does, and never changes the Pointer or anything else.

**Validates: Requirements 4.1, 4.5, 4.9**

### Property 6: Pointer smoothing moves part of the way

*For any* drawn position and target at least 10⁻⁶ apart, `smoothToward(drawn, target)` lies on the segment between them, strictly closer to the target, and not at the target.

**Validates: Requirements 4.6**

### Property 7: Locks match the hold model

*For any* Round_State (with generated Pointer start, Dark_Letters and `litUntil`) and any sequence of steps with generated tilts and step lengths, the Locks the Rules make equal those of a reference model fed with the Pointer position, the Screen time and the step length after each step. The model counts hold time only while the end-of-step position is inside one Letter_Field whose letter is lockable and not blocked, resets it on leaving or on the letter going dark, ignores YES, NO and empty space, Locks when the count reaches 2000 ms, and blocks the locked letter until the Pointer leaves it. In addition: at most one Lock per step; a correct Lock appends the letter and costs nothing; a wrong Lock leaves `spelled` unchanged, costs 10000 ms once, and is reported in that call's `wrongLock` and in no other call.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.10, 5.12**

### Property 8: Every Clue is well formed

*For any* Ghost_Name in `NAME_LIST`, any Spelled_Letters shorter than it and any generator state, `makeRealClue(next)` and `makeFakeClue(next, real)` give a text of 1–40 characters built from the Clue_Phrase_List and 1–3 distinct letters A–Z; the Real_Clue's letters contain the Next_Letter and the Fake_Clue's letters do not.

**Validates: Requirements 6.6**

### Property 9: A Clue's text alone gives its Match_Set

*For any* Clue that `makeRealClue`, `makeFakeClue` or `allClues` returns, `matchSet(clue.text)` equals `clue.letters`; and *for any* string that is not a text of `allClues()`, `matchSet` returns `null`.

**Validates: Requirements 6.7**

### Property 10: The Clue_Set changes only as specified

*For any* Round_State and any sequence of Rules calls: while `spelled` is unchanged, the Real_Clue, the Fake_Clue, `fakeAt` and `fakeFirst` stay the same, and `fakeShown` only goes from false to true, at the first step with `now ≥ fakeAt`; `fakeAt` is null or lies in `[madeAt + 5000, madeAt + 15000]`; when `spelled` grows and is still shorter than `name`, the call makes a new Clue_Set at that call's time with one Real_Clue for the new Next_Letter and reports `cluesChanged`; the shown set always holds exactly one Real_Clue and at most one Fake_Clue.

**Validates: Requirements 6.2, 6.8, 6.9, 6.11**

### Property 11: Medium_Signals follow the gap rule

*For any* Round_State and any time-ordered sequence of steps and Shake_Events from the Medium's holder, every call that reports `signal` is a step with no open window and `now ≥ shake.nextAt`, and it opens a window starting at that `now`; no `signal` is reported while a window is open; and the time between the close of one window (the counted shake, or `start + 3000`) and the `nextAt` of the next signal is between 6000 and 12000 ms.

**Validates: Requirements 7.1, 7.2**

### Property 12: Beat accounting is exact

*For any* Round_State with every letter dark and unlit (so that no Lock happens), no Shake_Events, and any time-ordered mix of steps and Keeper Tap_Events lasting at most 60 s with at most 40 taps, each Beat is kept at most once, each Beat_Window that ended with no On_Beat_Tap is one Missed_Beat, every tap outside every Beat_Window is an Off_Beat_Tap (including taps before 850 ms), a second or later tap in a window that is already kept is an Extra_Tap that changes nothing and is not counted in `offBeat`, taps exactly at `Beat − 150` and `Beat + 350` are on the beat, and the Candle_Time drops by exactly `elapsed + 1000 · missed + 1000 · offBeat` (Extra_Taps add nothing), compared with a reference model of the Beat_Windows.

**Validates: Requirements 8.2, 8.3, 8.4, 8.5, 8.6, 8.10, 8.16**

### Property 13: The Candle never rises, and every drop is reported

*For any* Round_State and any sequence of steps, tilts, Tap_Events and Shake_Events from any senders, and Player list changes, the Candle_Time never rises from one call to the next; and for each call made while Playing, the drop equals `burn · dt` (steps only) `+ 1000 · missed + 1000 · offBeat + 1000 · offFlash + 10000 · (wrongLock ? 1 : 0)` from that call's report.

**Validates: Requirements 8.11, 8.14**

### Property 14: One Beat_Cue per step, for the latest Beat

*For any* Round_State and any increasing sequence of step times, the reported `beat` values are strictly increasing, each step reports at most one, a step reports `floor((now − startedAt) / 1000)` exactly when that number is at least 1 and above every earlier report, and no other step reports a Beat.

**Validates: Requirements 8.9**

### Property 15: A finished Round is frozen

*For any* Round_State with Phase Won or Lost and any sequence of steps, tilts, events and Player list changes, every Rules function returns the same state object and a report with no wrong Lock, no costs, no Beat, no signal, no clue change and no end.

**Validates: Requirements 9.8, 9.9, 9.11**

### Property 16: The Rules are pure

*For any* `startRound` arguments and any sequence of Rules calls, running the sequence twice on deeply frozen inputs gives deep-equal states and reports both times, and no call throws (a write to a frozen argument would throw in strict mode).

**Validates: Requirements 3.1, 13.1**

### Property 17: Host payloads round-trip and the parser is exact

Changed by spirit-board-look — see its design.md.

*For any* valid `HostMsg` (Role lists of 1–4 distinct Roles in `ROLES` order, Clue lists with and without the Fake mark, `n` and `m` with `4 ≤ m ≤ 6` and `1 ≤ n ≤ m` in every Seer `roles` and every `clues` message, every Phase), `parseHostMsg(JSON.parse(JSON.stringify(msg)))` deep-equals `msg`; and *for any* JSON value and any valid payload with one change (field added, removed or retyped, unknown `k`, unknown Role, `f` other than 1, `c`, `n` or `m` missing, present without Seer in `r`, fractional, or out of range), `parseHostMsg` does not throw and returns `null` exactly when a reference predicate rejects the value.

**Validates: Requirements 6.3, 6.12, 6.13, 10.11**

### Property 18: Phone views show only what the Roles allow

*For any* sequence of phone events (`joined`, and private or broadcast payloads from a pool of valid, wrong-view and broken messages), after each `nextPhoneView` step: `joined` gives the Waiting_View with `rebuild`; a Role_View lists exactly the Roles of the latest private `roles` message; the view holds a Clue_Set (`seer`) only in a Role_View holding Seer; `signal` is set only for a private `signal` while the view holds Medium; `pulse` is set only for a private `beat` while the view holds Keeper; and a message that is broken, broadcast where only private is allowed, or for a Role the view does not hold, leaves the view unchanged with every flag false.

**Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.11**

### Property 19: Phantom_Bots answer only signals and Beats, in time

*For any* time-ordered sequence of received payloads (roles, signals, beats, phases, broken payloads) and random values, folding `botReceive` and `botDue`: every `"shake"` act is matched to exactly one earlier `signal` received while the bot holds Medium, 300–1500 ms before it; every `"tap"` act to exactly one earlier `beat` received while it holds Keeper, 30–150 ms before it; a draw below the miss chance gives no act; nothing else causes an act; and the same inputs give the same acts at the same times.

**Validates: Requirements 12.4, 12.5, 12.6, 12.8**

### Property 20: Phantom_Names are the lowest free numbers

Changed by spirit-board-look — see its design.md.

*For any* Player list of up to 8 names (including "Phantom N" names in any letter case) and a count of 1 or 2, `phantomNames` returns distinct names "Phantom N", each unused by the list when compared case-insensitively, each with the lowest N that is free once the earlier names in the result are counted as used.

**Validates: Requirements 12.1**

### Property 21: Screen feedback does not show Medium_Signals

*For any* Screen feedback state, list of reports and frame times, the output of `fxFrame` (sounds, flashes, flicker, scare, heart pulse, Cost_Text) is the same when every report's `signal` and `offFlash` values are changed and when the state's `shake` field is replaced.

**Validates: Requirements 7.11, 7.12, 7.13**

### Property 22: The Letter_Number follows the Spelled_Letters

*For any* Ghost_Name in `NAME_LIST` and any Spelled_Letters that are a proper prefix of it, `letterNumber` gives `n = spelled.length + 1` and `m = name.length` with `1 ≤ n ≤ m` and `4 ≤ m ≤ 6`; and *for any* Round_State and any sequence of Rules calls, `n` grows by exactly 1 in a call that adds a letter to the Spelled_Letters (while the name is not complete), stays the same in every other call, and `m` never changes during the Round.

**Validates: Requirements 6.12**

### Property 23: A Clue_Blink starts exactly when the Clue_Set differs

*For any* shown Clue_Set (or none) and any received Clue_Set, including received sets with the same texts as the shown one but another `n`, `m`, Fake mark or order, `clueSetsDiffer(shown, received)` equals a reference predicate (true when none is shown, or `n`, `m`, the length, or any `t` or Fake mark at any position differs); and *for any* sequence of phone events, `nextPhoneView` sets `blink` for a `roles` or `clues` message that holds a Clue_Set for a Seer exactly when that predicate is true for the Clue_Set the view showed before the message (none after `joined`, `watch`, `phase` or in a view without Seer), and never sets `blink` for any other event.

**Validates: Requirements 6.15, 6.17, 6.18, 10.10**

### Property 24: Cost_Text matches the report

*For any* Report, `costTextOf` returns `null` when `ended` is `"lost"` or when `wrongLock` is `null`, `offBeat` is 0 and `missed` is 0; and otherwise returns `"−" + Math.round(total / 1000) + " s"` with `total = (wrongLock !== null ? WRONG_LOCK_COST_MS : 0) + offBeat · OFF_BEAT_COST_MS + missed · MISS_COST_MS`, whatever the values of `offFlash`, `signal`, `beat` and `cluesChanged`.

**Validates: Requirements 5.13, 7.13, 8.15, 8.17, 8.19**

## Error Handling

| Situation | Handling | Requirement |
|---|---|---|
| Tilt payload that is not a Tilt_Value | `applyTilt` returns the same state; the Round goes on. | 4.9 |
| Event payload that is neither a State_Request nor a kit Input_Event | Ignored by the Round_Host. | — |
| Tap, shake or tilt from a Player without that Role | No change. | 4.5, 7.7, 8.7 |
| State_Request from a Player without a Role while Playing | `{ k: "watch" }`. | 11.3 |
| `sendPrivate` / `broadcast` returns "not sent" | Dropped; nothing queued (`realtime.md`). | 8.13 |
| "player-away" / "no-such-player" notice | Ignored; state goes again only as a State_Request reply. | 11.6 |
| Screen_Link leaves "ready" while Playing | `linkDown`: Guide tilt `[0, 0]`; the tick keeps stepping; Candle, Beats and Lost go on. | 4.10, 8.13 |
| Screen_Link gets a new Room (old one lost) while Playing | The new Player list drops every holder, so all Roles become unheld; the Round runs until the Candle dies; "Play again" returns to Lobby. A Player who joins the new Room is a Watcher. | 11.10 |
| Role_Holder drops | Keeps the Roles under the same Player_Id; the Round does not pause. | 11.5 |
| Role_Holder leaves the Player list | Roles unheld for the rest of the Round. | 11.10 |
| Phantom join rejected (room full, name taken) or slow | Counts as not joined; after 5000 ms: kick joined ones, close all, show the message, stay in Lobby. | 12.2 |
| Start pressed again while Phantoms join, or outside Lobby | Ignored. | 2.8, 12.7 |
| Step length negative, NaN or Infinity | Counted as 0 ms. | 4.7 |
| Very long gap between ticks (Screen tab was in the background) | The Round_Host burns the gap in steps of at most 100 ms, charges every Missed_Beat, sends one Beat_Cue for the latest Beat; the Round may end Lost. | 8.6, 8.9 |
| No Web Audio, or unlock throws, on the Screen | The Round starts; Screen sounds are skipped while `audio.isRunning()` is false. | 2.11 |
| `audio.play` throws | Caught; the visual feedback still shows. | 5.13 |
| Unreadable or wrong-view message on a phone | `nextPhoneView` returns the view unchanged; nothing runs. | 10.11 |
| Medium_Signal arrives while the phone is not a Medium view | Ignored, no sound and no Flash. | 10.11 |
| Seer message with a missing, fractional or out-of-range `n` or `m`, or `c`, `n`, `m` on a `roles` message without Seer | `parseHostMsg` returns `null`; the phone keeps its view and starts no Clue_Blink. | 6.12, 10.11 |
| Clue_Set arrives that is identical to the shown one (State_Request reply, "screen back", repeated `clues`) | `clueSetsDiffer` is false: no redraw, no Clue_Blink, a running blink continues. | 6.17 |
| `clues` message while the phone's view does not hold Seer | Ignored; the view stays unchanged. | 10.11 |
| Report with only `offFlash`, `signal`, `beat` or `cluesChanged` set | `costTextOf` gives `null`: no Cost_Text, no change to a Cost_Text that is shown. | 7.13 |
| Report that ends the Round as Lost | No Cost_Text; a shown one is cleared; the jump scare covers the page. | 5.13, 8.15, 8.19 |
| Screen page reload during a Round | The new page starts in Lobby, unlocks and broadcasts Lobby; old Phantoms stay dropped until their Grace_Period ends. | 11.7 |

## Testing Strategy

### Approach

- **Property tests** cover Properties 1–24 with fast-check, which the project already pins (`"fast-check": "4.10.2"`). Each property is one `it(...)` that runs `fc.assert(fc.property(...), { numRuns: 100 })` or more, with the comment tag `Feature: spirit-board, Property N: <property title>`. Generators live in `games/spirit-board/test-arbitraries.ts`: Seat lists, seeds, Tilt_Values (valid and broken), step lengths (including 0, negative, NaN, Infinity), time-ordered call sequences, Round_States with crafted Pointer, Dark_Letters and `litUntil`, host payloads and one-change mutations, phone event sequences.
- **Unit tests** cover the examples and edge cases of the prework: the exact Beat_Window edges, a double letter, Won and Lost in one call, the Phantom join timeout, State_Request replies, and so on. All criteria that Requirement 13.3 lists have a `describe` or `it` title with the criterion number in `games/spirit-board/rules.test.ts`, including the clue properties for 6.6 and 6.7.
- **Round_Host tests** run `createRoundHost` against a fake `HostLink` (records every call; the test fires `onInput`, `onEvent`, `onPlayers` and `onStatus` by hand), a manual scheduler, a manual clock and fake Phantom seats.
- **Integration tests** in `tests/` start the real Server and run the Round_Host in Node against a real Screen_Link, with Phantoms as players (Requirements 13.4–13.6).
- **Text checks** in `tests/spirit-board-files.test.ts` read files with `node:fs` (not allowed inside the Game_Folder) and reuse `maskSource` from `tests/imports.test.ts`.
- **A manual checklist** covers what Node cannot check: drawing, sound, sensors and phones.
- `vitest --run` and `tsc --noEmit` from the repository root, exit code 0, nothing skipped or marked todo (Requirement 13.7).

PBT fits this game well: the Rules, the clue parser, the payload parser, the phone view reducer, the Phantom_Bot and the Screen feedback timers are pure functions with large input spaces. DOM drawing, page serving and the shells get example and smoke tests instead.

### Game test driver: tests/helpers/spirit-board-driver.ts

The game tests need many Screen seconds in a few real seconds, and real sockets in between.

- The Server comes from `startTestServer()`. The host's Screen_Link is the real `createScreenLink` over Node's global `WebSocket`, with real timers and `performance.now()`.
- The Round_Host gets a separate `ManualClock` (the game clock), a manual scheduler that stores the tick function, and a fixed `random` (a seeded mulberry32 from `random.ts`). The Phantom_Bot drivers get the same clock and a seeded `random` too (Requirement 13.9).
- `advance(ms)` repeats, per 20 ms: move the game clock, run the Round_Host tick, poll the bot drivers, then `await` a 1 ms real timer so messages can cross the sockets. Screen time stands still while a message is in flight, so a Tap_Event is judged at the Screen time at which it was sent.
- The Guide's Phantom sends tilt through its 30 Hz Send_Loop in real time. After each tilt change, the driver waits in real time until `host.view.state.tilt` equals the new value before it advances the clock again. The steering code reads `host.view.state` (Pointer, Drift, Next_Letter, Dark_Letters, `litUntil`) and changes the tilt at most every 200 ms of Screen time, so a Round needs at most a few hundred real waits.
- Budget: a 90 s Round is 4500 ticks of about 1.2 ms real time, plus about 35 ms per tilt change. Each test stays well under the 30 s limit.

### Test files

Changed by spirit-board-look — see its design.md.

| File | What it covers |
|---|---|
| `games/spirit-board/rules.test.ts` | Properties 1, 2, 3, 4, 5, 7, 10, 11, 12, 13, 14, 15, 16, 22; Properties 8 and 9 for the 6.6 / 6.7 titles; examples: the deal of 2 and of 3 humans in "share" with the new Role_Pairs for several seeds (3.4, 3.13), 0 humans (3.11), `letterNumber` for a 5-letter name after 0, 1 and 4 Spelled_Letters and unchanged after a wrong Lock (6.12), each Beat_Window edge (8.4), a tap at 849 and 850 ms, a second tap in a kept window that changes nothing and reports nothing (8.16), a step that passes 3 windows (3 misses, 1 cue), shake inside, at the end of, and after a window (7.3, 7.4, 7.5), shake while lit with no window (7.10), wrong Lock (5.3), OTTO's double T (5.4), the last letter and the Candle reaching 0 in one call (9.3), tilt reset on drop, leave and `linkDown` (4.10), unheld Roles (11.10). |
| `games/spirit-board/board.test.ts` | Fields never overlap or touch; centre in no field; `fieldAt` edges included. |
| `games/spirit-board/clues.test.ts` | `matchSet` examples for every zone and the row ends; the longest text is at most 40 characters. |
| `games/spirit-board/random.test.ts` | Same seed gives the same sequence; values in [0, 1); `shuffle` keeps the elements. |
| `games/spirit-board/wire.test.ts` | Property 17; examples: a Seer's `roles` and a `clues` message carry `n` and `m`, a `roles` message for a non-Seer carries none, `n` 0, `n > m`, `m` 3 or 7, and fractional values are rejected (6.3, 6.12). |
| `games/spirit-board/phantom-names.test.ts` | Property 20; "phantom 1" taken in lower case gives "Phantom 2". |
| `games/spirit-board/phantom-bot.test.ts` | Property 19; the driver reads each private once and never sends a State_Request (12.9). |
| `games/spirit-board/round-host.test.ts` | `humans()` (2.2); 1 human with "share" creates 2 Phantoms with distinct names and deals only after both are connected (2.3, 12.1); exactly one lock and `startedAt` = deal time (2.5); unlock and Lobby broadcast on "ready" (2.6, 11.7); second Start ignored (2.8, 12.7); roles first, one per holder and Watcher, no foreign ids (3.7); every broadcast is a phase message (3.10, 6.10, 7.8); late joiner gets `watch` (3.12); Beat_Cue, Medium_Signal and Clue_Set go to the right holder only (6.3, 7.1, 8.9); the Seer's first `roles` message, each `clues` message and the State_Request reply carry the Letter_Number of the current state, and no other message, broadcast or Player gets one (6.3, 6.13, 6.14, 11.2); "not sent" is not retried and the tick keeps stepping while not "ready" (8.13, 11.6); one end broadcast (9.6); Play again kicks connected and dropped own Phantoms and returns to Lobby (9.7); every State_Request reply (11.2–11.4); join timeout and rejected join (12.2); one 2200 ms gap in which the Pointer moves off a letter does not lock it (5.1, 8.6); no beat, signal or clues message from an ended report, only the end broadcast (9.9); two Rounds started with different `random()` values get different names or Dark_Letters (5.9). |
| `games/spirit-board/screen-fx.test.ts` | Property 6 (`smoothToward`); Property 21; Property 24; Cost_Text examples: "−10 s" for a wrong Lock, "−2 s" for two Missed_Beats, one total for a report with a wrong Lock and a Missed_Beat, a second Cost_Text replaces the first and restarts the 1200 ms, it expires at `until`, an Off_Flash_Shake gives none, a Lost report gives none and clears one (8.17–8.19, 7.13); `endText` is "You found the spirit: NAME" when Won, `null` in Lost before `scareUntil`, "The candle died" from `scareUntil` on, and `null` in Lobby and Playing (9.4, 9.5); wrong-Lock feedback once (5.13); one flicker for several misses, no sound (8.15); heart pulse once per new Beat and none after the end (8.12, 9.9); scare starts in the frame of the Lost report and lasts 2000 ms, then Play again shows (9.5, 9.10); `showSeatChoice` for 0–8 humans (2.10). |
| `games/spirit-board/phone-view.test.ts` | Properties 18 and 23; examples for each row of the view table (10.5–10.7, 10.10): the first Clue_Set after `joined` blinks, the same `roles` message sent again does not and does not rebuild, a `clues` message with the same texts but another `n` blinks, one with a swapped order or a changed Fake mark blinks (6.15, 6.17). |
| `games/spirit-board/phone.test.ts` | With a fake `Document` and `Window`, as in `clients/phone/demo-controller.test.ts`: Roles in `ROLES` order with name, sentence and part (10.2); the same Roles twice leave one `deviceorientation` and one `devicemotion` listener (10.9, 11.8); one `sync` per `joined` and one after screen back (11.1, 11.9); a Medium_Signal calls `parts.signal` once and never `vibrate` (10.3); a Beat_Cue toggles the pulse class and plays nothing (10.4); the Seer's block shows "Letter N of M" (set with `textContent`) above the clue items, and a new Clue_Set replaces the line and every item (6.4, 10.10); a differing Clue_Set puts `clue-blink` on the clue list element only and removes it after `CLUE_BLINK_MS` with the fake timer, a second differing Clue_Set during the blink restarts it, an identical one changes neither the class nor the timer, and the Fake_Tell class stays on Fake_Clue items and on no Real_Clue item (6.15–6.17). |
| `kit/phantoms/phantom.test.ts` | Moved test, unchanged. |
| `clients/screen/room-view.test.ts` | `joinUrl` with `"/spirit-board/phone/"` (1.3). |
| `server/static-files.test.ts` | `/spirit-board/` and `/spirit-board/phone/` serve their `index.html`; `/spirit-board` and `/spirit-board/phone` redirect with 301, query kept, for GET and HEAD (1.1, 1.6). |
| `tests/spirit-board-win.test.ts` | Requirement 13.4: 4 test Phantoms, Start, steering, Won, the right Clue_Sets to the Seer only, each with `n` equal to the number of Spelled_Letters + 1 at that time and `m` equal to the Ghost_Name length, every Phantom gets the won result. |
| `tests/spirit-board-lose.test.ts` | Requirement 13.5: no taps, no tilt, Lost, each ended Beat_Window counted as one Missed_Beat. |
| `tests/spirit-board-rejoin.test.ts` | Requirement 13.6: the Seer's Phantom goes offline until dropped, comes back, sends `{ k: "sync" }`, and within 2000 ms gets its Roles and the current Clue_Set and Letter_Number with the same Player_Id. |
| `tests/spirit-board-files.test.ts` | Page titles (1.4); background luminance and no `<link rel="stylesheet">` (1.7); the banned words in `rules.ts`, `round-host.ts`, `phantom-bot.ts` and the other pure files (13.2); no Role names in `clients/` and `server/` (14.3); `game.yaml` keys as column-1 lines, `id` and `title`, and the contents of 14.8; no name from `.kiro/trademarks.txt` in the Game_Folder or page texts (14.5); no `phantoms/` folder (14.9). |
| `tests/imports.test.ts` | The changed dependency rules (14.1, 14.2, 14.6, 14.9) and that the game Page_Entries import no demo or debug module (1.8, 1.10). |

### Manual checklist

Run with a laptop as Screen and one iPhone and one Android phone over the cloudflared tunnel:

1. `/spirit-board/` shows the dark page, title, task text, code and QR; the QR opens `/spirit-board/phone/?room=…`; `/` and `/phone/` still show the kit demo.
2. With 1 phone: Start creates 2 Phantoms, the phone shows Guide and Seer, the Candle burns, the heart pulses with a sound. The Seer part shows "Letter 1 of M" above the clues.
3. Tilt moves the Pointer smoothly; Drift is felt but can be fought; holding 2 s locks a letter; a wrong letter flashes red, flickers the Candle, shows "−10 s" near the Candle for about a second and plays the wrong sound. A missed Beat shows "−1 s" and a flicker, with no sound. After a correct Lock the phone's line reads "Letter 2 of M", the clue list brightens once and stays readable, and the Fake_Tell flicker is still only on a Fake_Clue.
4. With 2 phones and "share roles": one phone holds Guide and Seer (tilt and clues), the other holds Medium and Keeper. The second phone flashes and beeps for the Medium_Signal and pulses its heart on each Beat with no sound or vibration for the pulse. With 3 phones the Medium and Keeper phone is the same one in every Round.
5. A counted shake lights the dark letters for 5 s; a missed signal shows nothing anywhere.
6. Lock the phone and unlock it mid-Round: it comes back to the same Role_View.
7. Win shows the ghost, the name and "You found the spirit: NAME"; losing shows the jump scare for 2 s with no other text, then the name, "The candle died" and "Play again"; Play again removes the Phantoms and returns every phone to "Waiting".

## Risks

Changed by spirit-board-look — see its design.md.

- **Difficulty is a first guess.** Drift speed, gap range, Dark_Letter count and the Phantom miss chances come from reasoning, not play. All are constants in `constants.ts`; tune after the first real games.
- **A Dark Next_Letter can stall the team** for up to one gap plus one window (about 15 s). That is part of the design (the Medium matters), but if it feels slow, shorten `SIGNAL_GAP_MS` first.
- **Neighbour clues name a letter.** "beside the G" makes the Seer's job easier than zone clues. If play shows the Seer has too little to do, drop the neighbour family or weight zone clues higher; Property 9 keeps either choice correct.
- **Screen tab in the background.** Browsers slow `setInterval` to about once a second in hidden tabs, so the gaps between ticks get long and Beats are missed in bulk. The Round_Host splits each gap into steps of at most 100 ms, so every Missed_Beat is still charged, but a letter locks only if the Pointer really held it. The Screen is the shared display and stays visible during play; the Wake Lock is a phone-only concern.
- **Bot timing depends on the 20 ms tick.** The Phantom_Bot sees a message at the next poll. The chosen delay ranges leave over 100 ms of margin to the bounds of Requirements 12.4 and 12.5; a much slower tick would need smaller delays.
- **Game tests mix a fake clock with real sockets.** The lock-step driver keeps Screen time still while messages travel, but a slow CI machine makes the real waits longer. The 30 s budget has about a factor of two of slack; if it gets tight, advance 40 ms per tick in the lose test.
- **The jump scare and sounds are placeholders.** Drawn and synthesised now; replaced in polish without touching the Rules or the Round_Host.
