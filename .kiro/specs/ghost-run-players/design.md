# Design Document: ghost-run-players

## Overview

This design follows `requirements.md` in this folder. The Round_Host gets a Ghost_Count that equals the joined Phones plus the Phantom seats it fills. A `phantoms` option, set from `?phantoms=N` on the Screen page, is the only way a Phantom joins. The lobby, the Start control and the seat labels read the new host view. A reloaded Screen unlocks its room in the lobby.

The changes are in `games/ghost-run/` and `tests/`. `kit/` and `server/` do not change. `constants.ts` and the rules in `rules/` do not change, except that `newRound` is called with a different count.

## Architecture

```mermaid
flowchart LR
  URL["screen.ts: phantomsOption(location.search)"] -->|"1 to 3, or absent"| RH["host/round-host.ts createRoundHost"]
  LINK["ScreenLink (kit, unchanged)"] -->|"players, status, onStatus"| RH
  RH -->|"HostView: humans, phantoms, names"| LV["screen/lobby-view.ts"]
  RH -->|"newRound(ghostCount, seed)"| RULES["rules/step.ts newRound"]
  RH -->|"ghost-index: ghost, seats = ghostCount"| PH["phone.ts (reads ghost only)"]
  RH -->|"HostView: names, state"| SC["screen.ts play view"]
```

## Ghost count flow

1. `start()` takes a snapshot of the connected human Phones, sorted by slot. Let `h` be the snapshot length, capped at `SEATS` (4).
2. The option is `phantoms`, which is 1 to 3 when the Screen passed a valid value and 0 otherwise. The number of Phantom seats is `phantomCount = min(phantoms, SEATS - h)`.
3. If `phantomCount` is 0, `start()` calls `deal` at once. If `h` is also 0, `start()` returns "ignored".
4. If `phantomCount` is above 0, `start()` creates that many seats, joins them, and returns "waiting". The round starts when every seat connects, as it does today.
5. `deal(snapshot, seats)` sets `ghostCount = h + seats.length`. Each value is in 1 to 4. It calls `newRound(ghostCount, seed)`, then sends one `ghost-index` per human with `{ k: "ghost-index", ghost: k, seats: ghostCount }`. Phantom ghosts take the indices `h` to `ghostCount - 1`.

The one rule is that `phantomCount` is 0 when the option is absent. Without the option, no code path creates a Phantom seat.

## Files

| File | Kind | Change |
|---|---|---|
| `games/ghost-run/host/round-host.ts` | host | Adds the `phantoms` dep, fills `min(phantoms, SEATS - h)` seats, deals with `ghostCount`, adds `onStatus` to `HostLink`, unlocks in the lobby, adds `phantoms` and `names` to `HostView`. |
| `games/ghost-run/host/round-host.test.ts` | test | `makeEnv` takes the option. Tests that need Phantoms pass it. New tests for Requirements 1, 3 and 5. |
| `games/ghost-run/rules/step.test.ts` | test | One test that `newRound` clamps 0 to 1 ghost and 9 to 4 ghosts (Requirement 1.5). `step.ts` is unchanged. |
| `games/ghost-run/screen/phantoms-param.ts` | pure (new) | `phantomsOption(search)`: returns 1 to 3 for a valid value, otherwise `undefined`. |
| `games/ghost-run/screen/phantoms-param.test.ts` | test (new) | Valid values 1, 2 and 3; invalid values 0, 4, `x`, empty, `2.0`, and a missing key. |
| `games/ghost-run/screen.ts` | DOM wiring | Passes `phantoms: phantomsOption(win.location.search)` to `createRoundHost`. Uses `v.names` for the play view. Removes `seatNames`. |
| `games/ghost-run/screen/frame.ts` | pure | Removes `ghostNames`, since the host now supplies `names`. `lobbyStatusText` takes `phantoms`. |
| `games/ghost-run/screen/frame.test.ts` | test | Removes the `ghostNames` block. Adds `lobbyStatusText` cases for `phantoms`. |
| `games/ghost-run/screen/lobby-view.ts` | DOM | Fixed hint text. Seat labels follow `phantoms`. `update` takes the view and `names` from it. |
| `games/ghost-run/screen/lobby-view.test.ts` | test | The fixture gets `phantoms` and human-only `names`. Adds cases for the hint and the seat labels. |
| `tests/helpers/ghost-run-fakes.ts` | test helper | `createFakeLink` adds `onStatus`, which returns a no-op cancel and fires no status. |
| `tests/ghost-run.test.ts` | test | The host gets `phantoms: 3`. Assertions do not change. |
| `tests/ghost-run-outcomes.test.ts` | test | `createEnv` gets `phantoms: 3`. Assertions do not change. |
| `tests/ghost-run-counts.test.ts` | test (new) | Whole-round ESCAPED tests for 1, 2, 3 and 4 human ghosts, with no Phantoms. |
| `games/ghost-run/phone.ts` | none | Reads `ghost` from `ghost-index` and ignores `seats`. It needs no change. |
| `clients/screen/ghost-run.ts` | none | Passes the window to `mountGhostRunScreen`, which reads the URL. |

## Components and Interfaces

### 1. Round_Host options and the link

```ts
export type HostLink = Pick<
  ScreenLink,
  "onInput" | "onPlayers" | "onStatus" | "players" | "room" | "status"
  | "sendPrivate" | "broadcast" | "lock" | "unlock" | "kick"
>;

export type RoundHostDeps = {
  link: HostLink;
  now: () => Ms;
  every: (ms: Ms, fn: () => void) => Cancel;
  random: () => number;
  newPhantom: () => PhantomSeat;
  phantomJumps?: PhantomJumps;
  phantoms?: number | undefined; // the Phantoms_Option; only an integer 1 to 3 is used
};
```

Inside `createRoundHost`, the option is checked once:

```ts
const phantoms = Number.isInteger(deps.phantoms) && deps.phantoms! >= 1 && deps.phantoms! <= 3 ? deps.phantoms! : 0;
```

Written this way, the host defends itself even if a caller passes a bad value. The Screen also filters the value, so both layers agree.

### 2. `start()`

```ts
start() {
  if (disposed || state !== null || waiting !== null) return "ignored";
  const room = link.room;
  if (link.status !== "ready" || room === null) return "ignored";
  const snapshot = humanSnapshot(); // connected, not own Phantoms, sorted by slot, with name
  const h = Math.min(snapshot.length, SEATS);
  if (h === 0 && phantoms === 0) return "ignored"; // Requirement 1.4
  joinFailed = false;
  const count = Math.min(phantoms, SEATS - h); // 0 when the option is absent
  if (count === 0) {
    deal(snapshot, []);
    notify();
    return "started";
  }
  const seats: PhantomSeat[] = [];
  for (let i = 0; i < count; i += 1) {
    const seat = deps.newPhantom();
    seats.push(seat);
    try {
      seat.join(room.code, phantomName(h + i));
    } catch {
      // A join that throws counts as not joined. The wait still runs the full limit.
    }
  }
  waiting = { pressedAt: deps.now(), snapshot, seats };
  notify();
  return "waiting";
}
```

With the option set and no human, `h` is 0, and `start()` returns "waiting" (Requirements 3.5 and 3.6), not "ignored".

### 3. `deal`

```ts
function deal(snapshot: readonly Seat[], seats: readonly PhantomSeat[]): void {
  const human = snapshot.slice(0, SEATS);
  const ghostCount = human.length + seats.length; // 1 to 4
  const seed = Math.floor(deps.random() * 2 ** 32);
  state = newRound(ghostCount, seed);
  link.lock();
  ghostIds = human.map((s) => s.id);
  roundNames = [...human.map((s) => s.name), ...seats.map(() => "Phantom")];
  phantomJumps = scheduleJumps(state.course, seats.map((_, i) => human.length + i), deps.random);
  // counters, cursor, pendingJumps and lastJump reset as today
  ghostIds.forEach((id, k) => {
    link.sendPrivate(id, { k: "ghost-index", ghost: k, seats: ghostCount });
  });
  // the watch messages for extra humans stay as today
}
```

`roundNames` is the only new state. It holds the names of the round's ghosts in index order.

### 4. Unlock in the lobby (Requirement 5)

```ts
function unlockInLobby(): void {
  if (!disposed && state === null && link.status === "ready") link.unlock();
}

unlockInLobby(); // a host made from a reloaded Screen starts in the lobby
const cancels: Cancel[] = [
  link.onInput((from, v) => onInput(from, v)),
  link.onPlayers(() => notify()),
  link.onStatus((s) => {
    if (s === "ready") unlockInLobby();
  }),
];
```

`deal` still calls `link.lock()`, and `playAgain` still calls `link.unlock()`. A ready status during a round does nothing, because `state` is not null.

### 5. `HostView`

```ts
export type HostView = {
  phase: HostPhase;
  waiting: boolean;
  joinFailed: boolean;
  humans: number; // connected human Phones, not own Phantoms
  phantoms: number; // the Phantoms_Option value; 0 when absent
  names: readonly string[]; // lobby: human names in slot order. Round: one per ghost, "Phantom" for Phantom seats
  state: RoundState | null;
  lastJump: readonly (number | null)[];
};
```

The `names` getter returns `roundNames` while `state` is set. Otherwise it returns the connected human names, sorted by slot and without own Phantoms.

### 6. Lobby_View

```ts
export type LobbyViewState = Pick<HostView, "humans" | "phantoms" | "names" | "waiting" | "joinFailed">;

export type LobbyView = {
  element: HTMLElement;
  update(view: LobbyViewState): void;
  dispose(): void;
};
```

Seat rendering, for seat `k` in 0 to 3:

- `k < humans`: solid ghost in `SEAT_COLOURS[k]`, with the name `names[k]` on its tag.
- `humans <= k < humans + phantomSeats`, where `phantomSeats = max(0, min(phantoms, SEATS - humans))`: dashed ghost, with the tag "Phantom".
- Any other seat: dashed ghost, with no tag. This is an Empty_Seat.

The hint is the constant "1-4 players. Play solo to practise." It does not depend on `phantoms`. The Start button comes from `lobbyStatusText`.

### 7. `lobbyStatusText`

```ts
export function lobbyStatusText(view: { humans: number; phantoms: number; waiting: boolean; joinFailed: boolean }) {
  const canStart = view.humans > 0 || view.phantoms > 0;
  let notice: string | null = null;
  if (view.waiting) notice = "The ghosts are joining...";
  else if (view.joinFailed) notice = "The ghosts could not join. Press Start to try again.";
  return {
    startLabel: canStart ? "Start" : "Waiting for a phone...",
    startDisabled: !canStart,
    notice,
  };
}
```

This covers Requirements 4.5, 4.6 and 4.8. The status text never names Phantoms as the empty-seat rule (Requirement 4.9).

### 8. Screen

```ts
// screen/phantoms-param.ts
export function phantomsOption(search: string): number | undefined {
  const raw = new URLSearchParams(search).get("phantoms");
  if (raw === null || !/^[1-3]$/.test(raw)) return undefined;
  return Number(raw);
}
```

In `mountGhostRunScreen`, `createRoundHost` gets `phantoms: phantomsOption(win.location.search)`. `render` calls `lobby.update(v)` in the lobby. When the phase becomes `playing`, it sets `ghostNameList = v.names`. The `seatNames` helper and the `ghostNames` import go away.

`drawGhosts` already loops over `scene.ghostCount`, so Requirement 1.6 needs no change there.

## Data Models

`ghost-index` keeps its shape: `{ k: "ghost-index", ghost: number, seats: number }`. Its `seats` is now the Ghost_Count, 1 to 4, where it was always 4. The phone reads only `ghost`, so this has no effect on the phone.

No new message types are added.

## Constants

- `SEATS = 4` and `PHANTOM_JOIN_LIMIT_MS = 5000` do not change.
- The Phantoms_Option range is 1 to 3. The value is written as a literal in `phantoms-param.ts` and in the host check. It is not added to `constants.ts`, because a `phantoms` value above 3 would leave no seat for a player (see Decisions).

## Correctness Properties

### Property 1: Ghosts are the joined players

**Validates: Requirements 1.1, 1.2, 1.6**

The round has one ghost for each seat in the Ghost_Count. The `newRound` call, the `ghost-index` message and the Screen drawing all use the same count.
### Property 2: No Phantoms without the option

**Validates: Requirements 1.3, 1.4**

Without the Phantoms_Option, the Round_Host creates no Phantom_Seat. With no Human_Seat, `start()` returns "ignored" and no round starts.
### Property 3: The Ghost_Count stays from 1 to 4

**Validates: Requirements 1.5**

`newRound` clamps a seats value below 1 or above 4 to a Ghost_Count from 1 to 4.
### Property 4: Only a good Phantoms_Switch is used

**Validates: Requirements 3.1, 3.2**

A `phantoms` value that is an integer from 1 to 3 becomes the Phantoms_Option. Any other value, or no value, is ignored.
### Property 5: Phantoms never fill more than 4 seats

**Validates: Requirements 3.3, 3.4**

The number of Phantom_Seats is at most the Phantoms_Option value and at most 4 minus the number of Human_Seats.
### Property 6: Every ghost count can escape

**Validates: Requirements 2.1, 2.3, 2.6**

With the balance values unchanged and no missed jump, a round of 1, 2, 3 or 4 ghosts ends ESCAPED.
### Property 7: Start follows the seats

**Validates: Requirements 4.5, 4.6, 4.8**

Without the Phantoms_Option, the Start_Control is disabled until a Human_Seat is filled. With the option, it is always enabled.
### Property 8: The room is unlocked in the lobby and locked in a round

**Validates: Requirements 5.1, 5.2, 5.3**

The Round_Host calls `link.unlock()` when the lobby starts or when the link becomes ready. It calls `link.lock()` when a round starts.

## Error Handling

- An invalid `phantoms` value is ignored in both places: the Screen does not pass it, and the host treats it as absent.
- A Phantom whose `join` throws counts as not joined, as it does today. The wait runs its full limit, then `failJoin` runs.
- If `newRound` gets a count outside 1 to 4, its clamp applies. The host never sends one, because `ghostCount` is 1 to 4 by construction.
- A `ready` status during a round does not unlock the room, because the lobby is over.

## Testing Strategy

Example tests only. No property-based tests. Each requirement maps to a fixed example.

**`games/ghost-run/host/round-host.test.ts`**

- Requirement 1.1 to 1.3: no option, one human. `start()` returns "started". The `ghost-index` messages are `seats: 1`. No Phantom seat is created.
- Requirement 1.4: no option, no human. `start()` returns "ignored" (the existing test).
- Requirement 3.3 and 3.4: option 3, four humans. `start()` returns "started" with no seat. Option 2, two humans. Two Phantom seats are created, and the `ghost-index` messages say `seats: 4`.
- Requirement 3.5 and 3.6: option 3, no human. `start()` returns "waiting", not "ignored". After the three seats connect, the round starts with `seats: 3`.
- Requirement 1.7: `view.names` lists the human names in slot order. During a round, it adds "Phantom" for each Phantom seat. Own Phantoms never appear in `names`.
- `view.phantoms` is 0 with no option, and the option value with it. Options 0, 4 and 1.5 act as absent.
- Requirement 5.1 and 5.6: a link that is `ready` when the host is made calls `unlock()` once, and does not lock.
- Requirement 5.2: a link that is `connecting` when the host is made calls `unlock()` only after `onStatus` fires `ready`.
- Existing tests that expect Phantom seats or `seats: SEATS` pass the option. The one-human tests pass `phantoms: 3`. The two-human test that expects `seats: SEATS` passes `phantoms: 2`. Their assertions do not change.

**`games/ghost-run/rules/step.test.ts`**

- Requirement 1.5: `newRound(0, seed)` has 1 ghost, and `newRound(9, seed)` has 4 ghosts.

**`games/ghost-run/screen/phantoms-param.test.ts`**

- Requirement 3.1 and 3.2: `?phantoms=1`, `2` and `3` give 1, 2 and 3. `0`, `4`, `x`, empty, `2.0`, and a missing key give `undefined`.

**`games/ghost-run/screen/frame.test.ts`**

- Remove the `ghostNames` block.
- Requirement 4.5, 4.6 and 4.8: `lobbyStatusText` with no human and no phantoms is disabled, with the waiting label. With no human and `phantoms: 3`, it is enabled, with label "Start". With a human, it is enabled.

**`games/ghost-run/screen/lobby-view.test.ts`**

- Requirement 4.1 and 4.2: the hint reads "1-4 players. Play solo to practise." with `phantoms` 0 and with 3.
- Requirement 4.3: the seat row has 4 seats.
- Requirement 4.4: with `phantoms: 0` and one human, the empty seats have no "Phantom" text.
- Requirement 4.7: with `phantoms: 2` and one human, seats 1 and 2 are labelled "Phantom" and seat 3 has no label.
- The fixture `NAMES` becomes the human names only, for example `["Ann"]`.

**`tests/ghost-run-counts.test.ts`** (new)

The file has one test for each Ghost_Count of 1, 2, 3 and 4. Each test does the following:

1. Builds a fake link with `count` humans, with ids 1 to `count` and slots 1 to `count`. The fake clock, fake scheduler, `seededRandom(SEED)` and `createFakePhantomFactory` come from `tests/helpers/ghost-run-fakes.ts`. The option is not passed (Requirement 2.4).
2. Calls `host.start()`, which must return "started". The course is then in `host.view.state.course`.
3. For each human `k` (ghost index), takes the arrival time `arrivalTime(t0, k)` for every obstacle, using `rules/wave.ts`. The list of these times is the human's schedule.
4. Runs `runRound` with `beforeTick`. For each pending time `c` of ghost `k`, when `state.time >= c - DT_S / 2`, it sends one input `[counter, 0]` for that human and removes `c` from the list. The counter starts at 0 and rises by 1 for each jump, as the existing tests do (Requirement 2.3).
5. Runs with `maxTicks: 10000`, then asserts:
   - the round has a result, and `ticks < 10000` (Requirement 2.5);
   - exactly one `round-end` is in `broadcasts` (Requirement 2.6);
   - its `outcome` is "ESCAPED" (Requirement 2.6).

If a count test fails, the cause may be a rule issue. Report it. Do not patch `rules/` in this spec.

**Checkpoint.** `npx tsc --noEmit` and `npx vitest --run` pass from the workspace root, in one run.

## Decisions

- **Phantoms are a count, not a total.** `phantoms` is the number of Phantoms wanted, and the host caps it at `4 - humans`. This matches Requirement 3.3 and 3.4.
- **`HostView.phantoms` holds the option value, not the seat count.** The lobby computes the seats it will fill from `humans`. This keeps the view simple, and the seat count depends on the humans at the moment of the render.
- **Names come from the host, not from `link.players`.** Own Phantoms join the room, so they appear in `link.players`. The current `seatNames` helper could name a Phantom with a Player's name. `HostView.names` is built from the host's own snapshot, which excludes own Phantoms. This is a fix that the requirements need (Requirement 1.7). `ghostNames` is removed from `frame.ts`.
- **Empty seats have no label.** The current `renderSeats` labels every non-human seat "Phantom". That breaks Requirement 4.4, so the label now shows only for Phantom seats.
- **The hint is one fixed string.** Requirement 4.2 asks for the same hint in every mode, so no branch is needed.
- **The option range is 1 to 3.** A value of 4 would leave no seat for a player, and 0 means absent. The Screen and the host both filter values outside that range.
- **`phantoms` is typed `number | undefined`.** The Screen can pass the result of `phantomsOption` straight through, with no conditional spread.
- **The unlock runs at host creation and on each `ready` in the lobby.** Requirement 5.1 says "starts in the lobby", and a new host is always in the lobby. The `onStatus` listener covers a link that is not ready yet. `HostLink` gains `onStatus` for this, which is the only change to the link type.
- **Existing tests keep their assertions by passing the option.** A one-human test passes `phantoms: 3`. A two-human test that expects 4 seats passes `phantoms: 2`. This follows Requirement 3.7.
- **The count tests use humans only.** Requirement 2 is about players, so the tests use `count` humans and no option. This shows the rule directly, without Phantom seats.
- **The Phantom label is "Phantom" on the Screen.** Each Phantom still joins the room with its `phantomName(k)` name, as it does today.
- **No property-based tests.** Each requirement is a fixed example.
- **`tests/ghost-run-outcomes.test.ts` already exists.** It was added by ghost-run-launch, and it already has an injected `phantomJumps` dependency. This spec only adds the option to its host. The count tests go in a new file, `tests/ghost-run-counts.test.ts`, as Requirement 2.2 asks.
