# Design Document: ghost-run-host

## Overview

This design wires Ghost Run end to end. It adds the game spec file, the screen-side Round_Host, the phone jump input, the Phantom jump schedule, the wire messages, the Screen and Phone pages, and a whole-round test in Node.

The rules are fixed by ghost-run-rules. `games/ghost-run/rules/` and `games/ghost-run/constants.ts` do not change here (Requirement 7.10). The host-only numbers (tick period, step length, join limit) go in `games/ghost-run/host/host-constants.ts`. The phone jump counter comes from ghost-run-flick, through `kit/inputs/flick-input.ts`.

The design follows the spirit-board host and start scripts, with less code:

- The Round_Host is a factory, `createRoundHost(deps)`. Its link, clock, scheduler, random source and Phantom factory come in as `deps`, so a test can run a whole round in Node with no socket or DOM.
- The Screen and the Phone each have a start script in `clients/` that only starts the shell and hands it a game entry. The game entry lives in `games/ghost-run/`.
- Game state runs on the Screen. The server relays messages and does not know the rules.

Requirement numbers in this document refer to `requirements.md` in this folder.

## Architecture

```mermaid
flowchart LR
  subgraph clients
    SS["clients/screen/ghost-run.ts"]
    PS["clients/phone/ghost-run.ts"]
    SH["clients/screen/shell.ts (kit link, QR, room)"]
    PH["clients/phone/shell.ts (Start_Tap, Phone_Link)"]
  end
  subgraph games/ghost-run
    SC["screen.ts (stub: text and buttons)"]
    PN["phone.ts (stub: text and coloured boxes)"]
    RH["host/round-host.ts"]
    JI["host/jump-input.ts"]
    PJ["host/phantom-jumps.ts"]
    HC["host/host-constants.ts"]
    RU["rules/step.ts, course.ts, wave.ts, phantom.ts (unchanged)"]
  end
  subgraph kit
    LK["kit/sync (screen-link, phone-link, messages)"]
    PF["kit/phantoms/phantom.ts"]
    FI["kit/inputs/flick-input.ts"]
    SO["kit/outputs (signal-output)"]
  end
  SS --> SC
  PS --> PN
  SC --> RH
  RH --> JI
  RH --> PJ
  RH --> HC
  RH --> RU
  RH --> PF
  RH --> LK
  PJ --> RU
  JI --> RU
  PN --> FI
  PN --> SO
  SS --> SH
  PS --> PH
```

Dependency rules that hold for these files (checked by `tests/imports.test.ts`):

- `games/ghost-run/` imports only `kit/lobby`, `kit/sync`, `kit/inputs`, `kit/outputs`, `kit/phantoms` and its own folder. It does not import `kit/look` (Requirement 7.6).
- `clients/` never imports `kit/phantoms`. So the Screen start script does not create Phantoms. `screen.ts` creates them with the `Phantom` class and passes a factory to the Round_Host.
- Only the two start scripts may import a game's `screen.ts` or `phone.ts` (Requirement 7.5).

Round lifecycle:

```mermaid
stateDiagram-v2
  [*] --> Lobby
  Lobby --> Lobby: Start ignored (not ready, no human, or Waiting)
  Lobby --> Waiting: Start with Phantoms needed
  Lobby --> Playing: Start with 4 human Phones (no Phantoms)
  Waiting --> Playing: all Phantoms connected (deal)
  Waiting --> Lobby: PHANTOM_JOIN_LIMIT_MS passed (Phantoms removed, joinFailed shown)
  Playing --> Ended: step returns a result
  Ended --> Lobby: Another run pressed (room unlocked, Phantoms removed)
```

## Components and Interfaces

### games/ghost-run/game.yaml

The game spec file (Requirements 1.1 to 1.4). It uses the nested form of the spirit-board file, so each top-level key starts at column 1.

```yaml
# Ghost Run: the Game_Spec_File. Each top-level key starts at column 1 and appears once.
id: ghost-run
title: Ghost Run

players:
  min: 1
  max: 4

roles:
  ghost: Jumps with the phone to clear the obstacles.

inputs:
  ghost: flick

outputs:
  ghost:
    snag: sound, screen flash
```

The file has no checker in this spec. Requirement 1.4 is checked by the test in `games/ghost-run/game-spec.test.ts`, which reads the file. The repo has no YAML package, and this spec adds none. The test uses a small line reader for this two-level format (top-level keys at column 1, child keys indented by two spaces).

### games/ghost-run/host/host-constants.ts

Host-only numbers. It imports nothing (Requirement 2.5, 3.2, Decisions).

```ts
export const HOST_TICK_MS = 50;             // the Tick period (Requirement 3.2)
export const DT_S = 0.05;                   // the step length in round seconds (Requirement 3.2)
export const PHANTOM_JOIN_LIMIT_MS = 5000;  // the longest wait for Phantoms after a Start press (Requirement 2.6)
export const SEATS = 4;                     // Ghost_Count; the same value as MAX_GHOSTS
```

`SEATS` repeats `MAX_GHOSTS` from `constants.ts`, because the host reads this file and not the rules. The test in `round-host.test.ts` checks that both are 4.

`DT_S` is `HOST_TICK_MS / 1000`. A test checks this (Requirement 3.2).

### games/ghost-run/host/jump-input.ts

Turns a Phone's Jump_Counter into Jump_Events (Requirement 4). It holds no timers and no socket. The round host calls it from the input listener.

```ts
import type { JumpEvent } from "../rules/wave.ts";

export type Counter = {
  baseline: number; // the last valid Jump_Counter the screen received from this Phone (4.3, 4.5)
  last: number;     // the counter the next input is compared against, set at round start (4.4)
};
export type Counters = ReadonlyMap<PlayerId, Counter>;

/** v[0] when it is a non-negative integer, else null. v[1] is never read (4.1, 4.2). */
export function validCounter(v: readonly number[]): number | null;

/** Outside a round: store the baseline and emit no event (4.3). */
export function storeBaseline(counters: Counters, id: PlayerId, n: number): Counters;

/** At round start: last = baseline, or 0 for a Phone with no baseline (4.4). */
export function startCounters(counters: Counters, humanGhosts: ReadonlySet<PlayerId>): Counters;

/**
 * In a round, for a Human_Ghost with ghost index `ghost`: when n > last, emit n - last events
 * with the same time, then set last and baseline to n (4.5). Otherwise set them to n and emit none (4.6).
 */
export function countJumps(
  counters: Counters,
  id: PlayerId,
  n: number,
  ghost: number,
  time: number,
): { counters: Counters; events: JumpEvent[] };
```

`PlayerId` comes from `kit/sync/messages.ts`. Inputs from a Watcher or a Phantom never reach `countJumps` (4.8, 5.4), so the caller holds the ghost index map.

Phone inputs reach the host only while the Phone is connected, so `countJumps` needs no connection check. This meets Requirement 4.7: a disconnected Human_Ghost sends no input, so it emits no event. Its ghost index stays in the map.

### games/ghost-run/host/phantom-jumps.ts

The schedule of Phantom jumps (Requirement 5).

```ts
import type { Course } from "../rules/course.ts";
import type { JumpEvent } from "../rules/wave.ts";

/**
 * For each Obstacle in index order, and for each Phantom ghost in ascending index, draw one r
 * from `random` and build phantomJump(t0, k, r) (5.1). Returns exactly 20 events per Phantom
 * (one per Obstacle, 5.2), sorted by time (stable).
 */
export function schedulePhantomJumps(course: Course, phantomGhosts: readonly number[], random: () => number): JumpEvent[];

/**
 * The events with time <= end that are not yet passed, from `cursor` on (5.3).
 * Returns them and the new cursor. Each event is passed once.
 */
export function takeDue(
  jumps: readonly JumpEvent[],
  cursor: number,
  end: number,
): { due: JumpEvent[]; cursor: number };
```

Phantom jumps come from `phantomJump` in `rules/phantom.ts`, so the timing rule is not repeated here. Draw order matters for a fixed seed in a test: all `r` values are drawn after the seed draw of Requirement 3.1, in obstacle-major order.

A Phantom's jumps are ordered in time across Obstacles. Obstacles are 2.7 s apart, and each jump is at most 0.4 s from its arrival. `takeDue` depends only on the sorted list.

### games/ghost-run/host/round-host.ts

The screen-side host. It owns the lobby, the Start flow, the round loop, the Phantom seats and the messages (Requirements 2, 3, 5 and 6).

```ts
import type { Phantom } from "../../../kit/phantoms/phantom.ts";
import type { Cancel, Ms, PlayerId } from "../../../kit/sync/messages.ts";
import type { PlayerEntry, ScreenLink } from "../../../kit/sync/screen-link.ts";
import type { RoundState } from "../rules/step.ts";

export type HostLink = Pick<
  ScreenLink,
  "onInput" | "onPlayers" | "players" | "room" | "status" | "sendPrivate" | "broadcast" | "lock" | "unlock" | "kick"
>;

export type PhantomSeat = Pick<Phantom, "join" | "close" | "id">;

export type RoundHostDeps = {
  link: HostLink;
  now: () => Ms;                                  // used only for the join limit (2.6)
  every: (ms: Ms, fn: () => void) => Cancel;      // the kit Scheduler shape; called with HOST_TICK_MS
  random: () => number;                           // [0, 1)
  newPhantom: () => PhantomSeat;                  // one fresh Phantom per call
};

export type HostPhase = "lobby" | "playing" | "ended";

export type HostView = {
  phase: HostPhase;
  waiting: boolean;     // Phantoms of a Start press are joining (2.6, 2.9)
  joinFailed: boolean;  // the Phantoms failed to join, until the next Start press (2.6)
  humans: number;       // connected human Phones (2.1)
  state: RoundState | null;
};

export type RoundHost = {
  start(): "started" | "waiting" | "ignored";
  playAgain(): void;                              // Another_Run_Button, Ended only (3.7)
  readonly view: HostView;
  onChange(fn: () => void): Cancel;               // called after each Tick and each change of view
  dispose(): void;
};

export function createRoundHost(deps: RoundHostDeps): RoundHost;

/** The name of the Phantom for ghost index k (2.5). A fixed list, indexed by k. */
export function phantomName(k: number): string;
```

Internal state of `createRoundHost`:

- `state: RoundState | null`. Null in the Lobby.
- `waiting: { pressedAt: Ms; snapshot: Seat[]; seats: PhantomSeat[] } | null`. Set between a Start press and its deal or failure.
- `ghostIds: PlayerId[]`. `ghostIds[k]` is the Human_Ghost at index k (length is the number of human ghosts).
- `phantomSeats: PhantomSeat[]`, plus the ids of Phantoms that were kicked. The Phantom ids are read from `seat.id`, as the spirit-board host does.
- `pendingJumps: JumpEvent[]`, filled by inputs and drained by the Tick.
- `counters: Counters`.
- `phantomJumps: JumpEvent[]` and `cursor: number`, from `schedulePhantomJumps` and `takeDue`.

**Start (Requirements 2.2 to 2.9).**

1. Return `"ignored"` when disposed, when the phase is not Lobby, or when `waiting` is set (2.9). Also return `"ignored"` when `link.status` is not `"ready"` or `link.room` is null (2.3).
2. Take the human snapshot: connected Players that are not own Phantoms, sorted by `slot` ascending (2.4). When it is empty, return `"ignored"` (2.3).
3. Clear `joinFailed`.
4. Let `h = min(snapshot.length, SEATS)`. The human ghosts are the first `h` entries (indices 0 to h − 1). Let the Phantom indices be `h` to `SEATS − 1`.
5. When no Phantom is needed (h = 4), call `deal()` now and return `"started"`.
6. Otherwise, for each Phantom index k: call `newPhantom()`, then `join(link.room.code, phantomName(k))` inside a `try`. A join that throws counts as not joined, and the wait still runs the full limit. Set `waiting = { pressedAt: now(), snapshot, seats }` and return `"waiting"` (2.5).

**Tick (every HOST_TICK_MS).**

1. If disposed, return.
2. If `waiting` is set: when every seat is connected (`id !== null` and the Player is in `link.players` with `st` "connected"), call `deal()` (2.8). Otherwise, when `now() − pressedAt ≥ PHANTOM_JOIN_LIMIT_MS`, call `failJoin()` (2.6). Return.
3. If the phase is not playing, return.
4. `end = state.time + DT_S`. Compute `{due, cursor} = takeDue(phantomJumps, cursor, end)` (5.3). Set `jumps = [...pendingJumps, ...due]` and clear `pendingJumps`.
5. `prevResolved = state.resolved`. Set `next = step(state, DT_S, jumps)`. This is the only `step` call in the Tick, whatever `now()` says (3.2, 3.3).
6. For each newly resolved Wave `i` in `prevResolved .. next.resolved − 1`, and for each Human_Ghost k (k < ghostIds.length) with `next.credits[i][k] !== true`, call `sendPrivate(ghostIds[k], {k:"snag"})` (6.2). Phantom ghosts get nothing.
7. If `next.result !== null`, set the phase to ended and call `broadcast({k:"round-end", outcome, distance, cleanWaves, snags})` (3.4, 6.3). Otherwise keep the phase playing.
8. Call the `onChange` listeners.

**deal() (Requirements 2.4, 2.7, 3.1, 4.4, 5.1, 6.1).**

1. `seed = Math.floor(random() * 2 ** 32)` (3.1). This is the first random draw of the round.
2. `state = newRound(SEATS, seed)`. Call `link.lock()`.
3. Set `ghostIds` from the first `h` snapshot entries. Set `counters = startCounters(counters, new Set(ghostIds))` (4.4).
4. Set `phantomSeats` to the seats of the Phantom indices, and `phantomJumps = schedulePhantomJumps(state.course, phantomIndices, random)` (5.1, 5.2). Set `cursor = 0` and `pendingJumps = []`.
5. For each k, send `sendPrivate(ghostIds[k], {k:"ghost-index", ghost:k, seats:SEATS})` (6.1).
6. When more than SEATS human Phones are connected, send `{k:"watch"}` once to each connected human Phone that has no ghost (2.7). Otherwise send nothing.
7. Set the phase to playing. Phantoms need no messages.

**failJoin() (Requirement 2.6).**

Kick every seat that has an id, close every seat, set `waiting = null`, set `joinFailed = true`, and call the `onChange` listeners. The phase stays Lobby. The message stays until the next Start press (Requirement 2.6).

**Input (Requirements 4.1 to 4.8, 5.4).**

`onInput(from, v)`:

1. Return when disposed. Let `n = validCounter(v)`. When `n` is null, return with no change (4.2).
2. When the phase is lobby or ended, call `storeBaseline` (4.3). Return.
3. When `from` is an own Phantom, return (5.4). When `from` is a Watcher (not in `ghostIds`), return (4.8).
4. Otherwise `k = ghostIds.indexOf(from)`, and call `countJumps(counters, from, n, k, state.time)`. Append its events to `pendingJumps` (4.5, 4.6). `time` is the Round_Clock as of the last Tick.

**Other events.** The host keeps a link `onPlayers` listener only to call the `onChange` listeners, so the Lobby count (2.1) stays current.

**playAgain() (Requirement 3.7).** Return when disposed, when the phase is not ended. Kick and close the Phantom seats of the round, then clear `phantomSeats`, `ghostIds`, `pendingJumps`, `phantomJumps` and `cursor`. Set `state = null`. Call `link.unlock()` and `link.broadcast({k:"phase", ph:"lobby"})`. The counters are kept, so the baselines still hold (4.3).

**dispose().** Cancel the tick and the listeners, close every seat, and clear the listeners.

### games/ghost-run/screen.ts (stub)

```ts
export type GhostRunScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: HostLink;
  wsUrl: string;
};
export function mountGhostRunScreen(parts: GhostRunScreenParts): { dispose(): void };
```

The stub makes a Round_Host with these deps:

- `link`: `parts.link`.
- `now`: `() => win.performance.now()`.
- `every`: `(ms, fn) => { const h = win.setInterval(fn, ms); return () => win.clearInterval(h); }`.
- `random`: `Math.random`. The host and rules files do not call `Math.random`. Only the screen supplies it.
- `newPhantom`: `() => new Phantom({ url: parts.wsUrl })`. This is the only place that imports `kit/phantoms`.

It renders text only (Requirements 2.1, 3.5, 3.6, 2.6):

- Lobby: the count of human Phones, a "Start" button, and the join-failed text when `joinFailed` is set.
- Playing: the Round_Clock to two decimals, `gap` and `distance` in metres. No "Another run" button.
- Ended: the outcome, `distance`, `cleanWaves`, `snags` from `result`, and the "Another run" button.

The stub makes no `<canvas>` and calls no canvas API (Requirement 7.4). The room QR code and the room link come from the shell.

### games/ghost-run/phone.ts (stub)

```ts
import type { PhoneLink } from "../../kit/sync/phone-link.ts";
import type { Grant } from "../../kit/inputs/input-mode.ts";

export type GhostRunPhoneParts = {
  doc: Document;
  win: Window;
  link: Pick<PhoneLink, "on" | "setInput">;
  view: HTMLElement;                 // the shell's joined section
  grants: { shake: Grant };          // from the Start_Tap
  signal: (sound?: SoundSpec) => void; // shell: Signal_Output (sound and flash, no haptics)
  now: () => Ms;
  setTimer: Timer;
};
export function mountGhostRunPhone(parts: GhostRunPhoneParts): { dispose(): void };
```

`mountGhostRunPhone` does three things:

1. Starts the flick input with `mountFlickInput(doc, win, { grant: parts.grants.shake, now, setTimer, setInput: link.setInput })` (6.7). The shell calls this function only after the "Touch to start" tap, so nothing is sent before the tap (6.8).
2. Listens with `link.on` for `private` events and reacts:
   - `{k:"ghost-index", ghost, seats}`: shows the number `ghost` as text and a coloured box. The four colours are fixed in `phone.ts` and differ from each other (6.4).
   - `{k:"snag"}`: calls `signal()` once. That is one sound and one flash. The phone never calls a vibrate or haptic API (6.5).
   - `{k:"watch"}`: shows "You are watching this round."
   - `{k:"round-end", outcome, distance, cleanWaves, snags}`: shows the outcome text.
   - `{k:"phase", ph:"lobby"}`: shows the waiting text.
3. Returns `dispose()`, which stops the flick input and the listeners.

The stub makes no `<canvas>` (Requirement 7.4).

### clients/screen/ghost-run.ts and clients/phone/ghost-run.ts (start scripts)

Screen start script (mirrors `clients/screen/spirit-board.ts`):

```ts
import { mountGhostRunScreen } from "../../games/ghost-run/screen.ts";
import { startScreenShell } from "./shell.ts";

function main(): void {
  const app = document.getElementById("app");
  if (app === null) return;
  const shell = startScreenShell({ doc: document, win: window, phonePath: "/ghost-run/phone/" });
  app.textContent = "";
  mountGhostRunScreen({ doc: document, win: window, app, link: shell.link, wsUrl: shell.wsUrl });
}
main();
```

It creates no AudioOut, because the screen has no sound in this spec. It passes no `drawQr` or `retry`, because the screen stub has no canvas.

Phone start script (mirrors `clients/phone/spirit-board.ts`):

```ts
import { mountGhostRunPhone } from "../../games/ghost-run/phone.ts";
import { startPhoneShell } from "./shell.ts";

const app = document.getElementById("app");
if (app !== null) app.textContent = "";
startPhoneShell({ doc: document, win: window, createGame: mountGhostRunPhone });
```

It omits `installPhoneLook`, `grantDots` and `joinHeader`. The stub has no look (Requirement 7.4), and the shell's defaults apply.

### clients/ghost-run/index.html and clients/ghost-run/phone/index.html (pages)

Both pages copy the spirit-board pages (Requirement 7.1):

- `clients/ghost-run/index.html`: title "Ghost Run", `<div id="app"></div>`, `<script type="module" src="/screen/ghost-run.ts">`.
- `clients/ghost-run/phone/index.html`: title "Ghost Run – phone", `<div id="app"></div>`, `<script type="module" src="/phone/ghost-run.ts">`.

The script paths are relative to the Vite root `clients/`, as in the spirit-board pages.

### vite.config.ts (inputs)

Add two entries to `rolldownOptions.input`:

```ts
ghostRun: here("./clients/ghost-run/index.html"),
ghostRunPhone: here("./clients/ghost-run/phone/index.html"),
```

With root `clients`, the build writes `dist/ghost-run/index.html` and `dist/ghost-run/phone/index.html` (Requirement 7.2). The existing entries are unchanged.

### server (no change)

`server/static-files.ts` serves a path that ends in `/` as `<path>index.html` under `dist/`. So `/ghost-run/` maps to `dist/ghost-run/index.html`, and `/ghost-run/phone/` maps to `dist/ghost-run/phone/index.html`. Both pages then return their HTML (Requirement 7.3), with no change to the server. The dev server gets the same paths from Vite's own index serving, because the Vite root is `clients/`.

`/spirit-board` and `/spirit-board/phone` also get a 301 to the slash form. Requirement 7.3 does not ask for the redirect, so none is added (Decisions).

### Picker (no change)

`clients/picker/games.ts` lists Ghost Run with status "coming-soon" and no `href`. This spec leaves it so. The picker does not link to `/ghost-run/` yet (Decisions).

### tests/ghost-run.test.ts and the change to tests/imports.test.ts

`tests/ghost-run.test.ts` plays one full round in Node (Requirement 7.8). It has:

- A fake link. It records `sendPrivate` and `broadcast` calls, and delivers `onInput` calls in memory. `lock`, `unlock` and `kick` are recorded. Its `players` list holds the fake humans and the fake Phantoms, with `st: "connected"`.
- A fake clock. The test advances it by HOST_TICK_MS on each Tick.
- A fake scheduler. It stores the tick function and the test calls it.
- A seeded random source, built with `createRng` from `rules/course.ts`.
- A factory that returns fake Phantom seats. Each seat's `join` gives it an id and adds it to the fake `players`.
- One fake human in ghost seat 0, with the three other seats filled by Phantoms. The test sends the human's counter as jumps are due, and the round must end with ESCAPED or LOST within 10,000 Ticks.

It also has the whole-word scan of Requirement 7.9. The scan covers `games/ghost-run/host/` only (see Decisions for why not `rules/`).

Change to `tests/imports.test.ts` (Requirements 7.5 and 7.6), limited to these edits:

- In `checkRelative`, under `clients`: allow `to === "games/ghost-run/screen.ts"` from `clients/screen/ghost-run.ts`, and `to === "games/ghost-run/phone.ts"` from `clients/phone/ghost-run.ts`. Any other import of either stub fails.
- In `checkRelative`, under `games`: a `games/ghost-run` branch that allows `kit/lobby`, `kit/sync`, `kit/inputs`, `kit/outputs` and `kit/phantoms`, and not `kit/look`. The branch mirrors the spirit-board branch, minus `kit/look`.

Without the new games branch, `games/ghost-run` would fall into the generic rule that allows any `kit/` folder, so `kit/look` would pass.

## Data Models

- **Host constants**: `HOST_TICK_MS`, `DT_S`, `PHANTOM_JOIN_LIMIT_MS`, `SEATS` in `host-constants.ts`. All numbers.
- **Counter and Counters** (`jump-input.ts`): per Phone, `{ baseline, last }`. `last` matters only inside a round.
- **Seat snapshot**: `{ id, slot }` for each human at the Start press, sorted by slot.
- **Waiting record**: `{ pressedAt, snapshot, seats }`. Exists between a Start press and its deal or failure.
- **Phantom schedule**: a sorted `JumpEvent[]` and a cursor. The events are `{ ghost, time }` from `rules/wave.ts`.
- **RoundState**: owned by the rules. The host stores one value and replaces it with each `step` result.

No state is written to storage. A deploy or restart ends all rooms (`tech` steering).

## Round messages

| Direction | Message | When | Requirement |
|---|---|---|---|
| Screen to one Phone | `{k:"ghost-index", ghost, seats: 4}` | At deal, once per Human_Ghost | 6.1 |
| Screen to one Phone | `{k:"watch"}` | At deal, when more than 4 human Phones | 2.7 |
| Screen to one Phone | `{k:"snag"}` | When a Wave resolves and the Human_Ghost did not credit it | 6.2 |
| Screen to all Phones | `{k:"round-end", outcome, distance, cleanWaves, snags}` | Once, when `step` returns a result | 3.4, 6.3 |
| Screen to all Phones | `{k:"phase", ph:"lobby"}` | In `playAgain` | 3.7 |
| Phone to Screen | `v = [jump, modeCode]` through `kit/inputs/flick-input.ts` | After the Start_Tap | 6.7 |

The Screen sends no message to a Phantom, and it ignores every message from one (5.4).

## Correctness Properties

### Property 1: Start needs a human and a ready link

**Validates: Requirements 2.2, 2.3**

A Start press with no connected human Phone, or with the room link not ready, is ignored. No messages are sent, no Phantom is created and the Round_Host stays in the Lobby_Phase.
### Property 2: Seats follow slot order and always make four ghosts

**Validates: Requirements 2.4, 2.5**

The first 4 human Phones, by ascending slot number, become ghosts 0 to 3. Phantoms fill the other indices, so the Ghost_Count is always 4.
### Property 3: A late Tick is one step

**Validates: Requirements 3.3**

A Tick that runs late calls `step` once with DT_S. The Round_Clock moves only by `step` calls, never by the time a Tick missed.
### Property 4: Input from the Lobby_Phase never makes a Jump

**Validates: Requirements 4.2, 4.3, 4.4**

A `v[0]` that is not a non-negative integer is ignored. Valid input in the Lobby_Phase or Ended_Phase only sets the Baseline. A new round starts each Human_Ghost's last counter at that Baseline, or at 0.
### Property 5: A counter that grows by N gives N Jump_Events

**Validates: Requirements 4.5, 4.6**

If a Jump_Counter is higher than the last counter by N, the Round_Host emits N Jump_Events with the same time. If it is not higher, it emits none.
### Property 6: Watchers and Phantoms cannot add Jumps

**Validates: Requirements 4.8, 5.4**

Input from a Watcher and any message from a Phantom change no Baseline, no last counter and no Jump_Event.
### Property 7: Each Phantom jump is passed exactly once

**Validates: Requirements 5.2, 5.3**

Each Phantom_Ghost has exactly OBSTACLE_COUNT scheduled jumps. Each one is passed to `step` once, in the first Tick whose end time is at or after it.
### Property 8: Rules code stays pure and unchanged

**Validates: Requirements 7.9, 7.10**

No file in `games/ghost-run/host/` or `games/ghost-run/rules/` uses the words `document` or `window`. The rules files and `constants.ts` stay unchanged.

## Error Handling

- **Phantoms do not all join in time** (2.6): every seat is kicked and closed, the phase stays Lobby, and `joinFailed` shows until the next Start press. The limit is judged at Ticks, so the real limit can be up to one Tick (50 ms) late. A Tick that finds every Phantom connected deals the round, even if the limit has passed (Decisions).
- **A Phantom join throws** (2.5, 2.6): the seat counts as not joined. The wait then runs to the limit and fails. No retry.
- **A Phantom name clashes with a Player** (2.5): the server refuses the join, which counts as the join failure above. The fixed names reduce the chance of this.
- **Start pressed with no human, not ready, or while waiting** (2.3, 2.9): ignored. No message, no Phantom, no state change.
- **Invalid counter** (4.2): ignored. Baseline and last stay as they are.
- **Input from a Watcher or a Phantom** (4.8, 5.4): ignored, so no Jump_Event and no counter change.
- **A send returns "not sent"** (6.6): the host does not retry. The snag and round-end messages come from the Round_State, not from send results, so a failed send does not change the state.
- **Late Tick** (3.3): the host runs one `step` per Tick, so the Round_Clock slows down and never catches up.
- **Link drops during a round** (Requirement 3.1 and decisions of the requirements): the round keeps stepping. No Phone input arrives until the link returns.
- **Phone has no motion permission**: the flick input falls back to taps (ghost-run-flick), so the round still runs.
- **Round ends with the Phone disconnected**: the result still goes to every connected Phone. A disconnected Phone gets nothing and is not retried.

## Testing Strategy

Property-based testing does not apply. The requirements name fixed examples, exact messages and exact outcomes, so every test is an example-based Vitest test. Run them with `vitest --run`. No new dependency is added. The phone stub test uses `happy-dom`, which the repo already has.

Unit tests sit next to the code:

- **`host/host-constants.test.ts`** (Requirement 3.2): `DT_S * 1000` equals `HOST_TICK_MS`; `SEATS` equals `MAX_GHOSTS` from `games/ghost-run/constants.ts`.
- **`games/ghost-run/game-spec.test.ts`** (Requirements 1.1 to 1.4): reads `game.yaml` with the line reader. Checks `id`, `players.min` and `max`, one role `ghost`, its input `flick`, and that the only output is `snag` with exactly `sound` and `screen flash`.
- **`host/jump-input.test.ts`** (Requirement 4): `validCounter` on `[3, 1]`, `[-1, 0]`, `[1.5, 0]`, `["3"]` and `[]`. A counter of 5 then 8 gives three events at the same time and last becomes 8. A counter that does not rise gives no event. Lobby input stores the baseline and emits nothing. Round start sets last to baseline or 0.
- **`host/phantom-jumps.test.ts`** (Requirement 5): with 2 Phantoms and a 4-obstacle course, the schedule has 8 events, 4 per Phantom, sorted by time. Draws come in obstacle-major order: a recording random source checks it. `takeDue` passes each event once across Ticks, and never passes an event whose time is after `end`.
- **`host/round-host.test.ts`** (fake link, clock, scheduler and factory):
  - 2.2: one human and Start gives three Phantom seats and a "waiting" result. After every seat connects, the round starts.
  - 2.3: Start with no human, or with link status not ready, sends nothing and creates no seat.
  - 2.4: with human Phones in slots 5 and 2, ghosts 0 and 1 belong to the slot 2 and slot 5 Phones.
  - 2.5: Phantom names come from `phantomName(k)` for each missing index.
  - 2.6: with a fake clock past PHANTOM_JOIN_LIMIT_MS and a Phantom not connected, the seats are kicked and closed, the phase is Lobby, and `joinFailed` is true. The next Start clears it.
  - 2.7: with 5 human Phones, one gets `watch`.
  - 2.9: a second Start while waiting is ignored.
  - 3.1: the first random draw of the round is the seed, and `state.holders` and `ghostCount` are 4.
  - 3.3: with the fake clock jumping 500 ms between two Ticks, the second Tick makes one `step` call with DT_S (checked with a spy on `step`, or with the Round_Clock change of 0.05).
  - 3.7: `playAgain` unlocks, broadcasts the lobby phase, and removes the round Phantoms.
  - 5.4: a Phantom's input does not change the counters or the jump list.
  - 6.1: each Human_Ghost gets one `ghost-index` with its index and seats 4.
  - 6.2: a human ghost with a missed Wave gets one `snag`, and a Phantom ghost gets none.
  - 6.3: `round-end` is broadcast once, with the four Round_Result fields.
  - 6.6: a send that returns "not sent" is not repeated, and the Round_State is the same as in a run where it succeeded.
- **`games/ghost-run/phone.test.ts`** (happy-dom document, fake link, fake shell parts):
  - 6.4: `ghost-index` for index 0 to 3 shows the number and a box, and the four colours differ.
  - 6.5: `snag` calls `signal` once and does not call `navigator.vibrate`.
  - 6.7 and 6.8: `setInput` is not called until `mountGhostRunPhone` runs, and it is called with `[jump, modeCode]` after the input moves.
- **`games/ghost-run/screen.test.ts`** (happy-dom document, fake link): the Lobby text shows the human count (2.1), and the Ended view shows the outcome and the "Another run" button (3.5). The Playing view has no "Another run" button (3.6).

Whole-round test, in `tests/ghost-run.test.ts`:

- The full round described under Components (Requirement 7.8): one human, three Phantoms, a seeded random source, a fake clock advanced by HOST_TICK_MS per Tick. The round ends with ESCAPED or LOST within 10,000 Ticks, and the recorded messages include one `ghost-index`, the snag messages (if any) only to the human, and exactly one `round-end`.
- Requirement 7.9 scan: no file in `games/ghost-run/host/` contains the whole word `document` or `window`.

Import rule and file checks:

- `tests/imports.test.ts` (Requirements 7.5, 7.6): the change described under Components. Existing tests in that file keep running.
- Requirement 7.10: `git diff --quiet <base> -- games/ghost-run/rules games/ghost-run/constants.ts` is empty. This is a manual check at review time, not a unit test.
- Requirement 7.7: `git diff --quiet <base> -- clients/spirit-board clients/screen/spirit-board.ts clients/phone/spirit-board.ts clients/picker` is empty.

## Decisions

1. **Phantom_Join_Limit is 5000 ms**, held in `host-constants.ts`. It is judged at Ticks. A Tick that finds every Phantom connected deals the round, even when the limit has passed. This matches the spirit-board host.
2. **HOST_TICK_MS is 50 and DT_S is 0.05.** DT_S lives in `host-constants.ts`, not in `constants.ts`, because the rules must not change (Requirement 7.10). A test ties DT_S to HOST_TICK_MS.
3. **The round host is a factory, `createRoundHost(deps)`,** with the same dependency shape as spirit-board's host. The link is a `Pick` of `ScreenLink`, and `every` has the `Scheduler` shape.
4. **Ghost indices and Phantom names.** Human Phones fill indices 0 to h − 1 in slot order. Phantoms fill h to 3. `phantomName(k)` returns a fixed name from a list indexed by k (for example "Ash", "Brin", "Cole", "Dusk"). The spirit-board namer is not reused, because games cannot import each other.
5. **Phantoms send nothing.** There is no bot driver. Phantoms are only seats that connect, so the room has the right number of players. Their messages are ignored anyway (Requirement 5.4).
6. **The Phantom factory lives in `screen.ts`.** `clients/` must not import `kit/phantoms` (existing import rule). The start script passes only `wsUrl`.
7. **No canvas and no QR drawing in the game.** The shell draws the room code and QR code, so the stub does not need `drawQr`. This keeps Requirement 7.4.
8. **The Phone flick input uses the `shake` grant.** Both sensors use the motion permission (`start-tap.ts` requests both in one shape). `StartGrants` has no flick key, so no change to `start-tap.ts`.
9. **Snag feedback is `signal()`.** The shell's Signal_Output plays one sound and one flash and has no haptic port. This meets Requirement 6.5.
10. **Four ghost colours** are fixed in `phone.ts`. They are not theme colours, because the stub has no look.
11. **`playAgain` removes the round's Phantoms.** Requirement 3.7 does not say so. Without this, the next Start would add a second set of Phantoms with the same names, and the Lobby count and the room would drift.
12. **Snag messages come only from the Round_State.** The host compares `resolved` before and after each `step`, and checks `credits`. A failed send is never retried (Requirement 6.6).
13. **Jump events use the Round_Clock as of the last Tick**, so `time: state.time` is read at input time (Requirement 4.5).
14. **The watch message is sent only when more than 4 human Phones are connected** (Requirement 2.7). Human Phones past the fourth slot are watchers.
15. **No Lobby re-broadcast on link status change.** The spirit-board host sends `phase: lobby` when the link becomes ready. This spec does not need it, so it is left out.
16. **Random draw order** is fixed: the seed first (3.1), then one `r` per Obstacle per Phantom, obstacles in outer loop (5.1). A test records the draws to check it.
17. **Server: no change.** `server/static-files.ts` serves `/ghost-run/` and `/ghost-run/phone/` from their `index.html` files, so Requirement 7.3 is met. The 301 redirects that spirit-board has for `/spirit-board` and `/spirit-board/phone` are not added, because 7.3 does not ask for them.
18. **Picker: no change.** Ghost Run stays "coming-soon" in `clients/picker/games.ts`. Turning it on is a product decision for later.
19. **The game spec uses the nested YAML form** shown under `game.yaml`. The test reads it with a line reader, so this spec adds no dependency.
20. **Requirement 7.9 conflicts with Requirement 7.10, and this design resolves it by narrowing the scan.** Requirement 7.9 bans the whole words `document` and `window` in `games/ghost-run/host/` and `games/ghost-run/rules/`, comments included. Requirement 7.10 freezes `rules/`. The current `rules/` files contain `window` in comments (`wave.ts`) and in a variable name (`wave.test.ts`). Both cannot hold. This design keeps 7.10 and applies the 7.9 scan to `host/` only, because the host is the screen-side code that could touch the DOM. **The user must decide this. If 7.9 must cover `rules/`, the rules files need a rename of `window` in a later spec, and 7.10 must be amended.**
21. **Requirement 2.6 wording.** The requirement says the Round_Host "shall remove every Phantom of that Start press from the room". Here that means kick plus close, the same as `releasePhantoms` in spirit-board.
