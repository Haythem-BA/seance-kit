# Design Document: play-test-fixes

## Overview

This design covers the seven requirements in `requirements.md`. It changes no Spirit Board rule and adds no npm package. Each section below names the files and functions to change, and the test names to update.

Main decisions:

- **Game_Id joins the Stored_Room.** The Screen decides between a rejoin and a new room from the stored `game` field. No kit code changes for this.
- **One helper ends a stored room.** `endStoredRoom` in `kit/sync/end-stored-room.ts` is used by the Picker only.
- **Per-count balance constants are scalar lines.** `step.ts` picks the constant by Ghost_Count, so the override hook keeps working.

## Architecture

No new packages. Changes touch the Picker and Screen clients (`clients/picker`, `clients/screen`), the Phone shell (`clients/phone`), the Ghost Run game (`games/ghost-run`), the MCP tools (`tools/mcp`), and the static file server (`server/`). Each game stays in its own folder. `kit/` gets one new file, `kit/sync/end-stored-room.ts`, because `clients/picker` may import only `kit/` and its own folder (`tests/imports.test.ts`).

## Components and Interfaces

The interfaces named in this design are `endStoredRoom` (below) and the `gameId` option of `startScreenShell`. The per-requirement sections list the other changed functions and their new parameters.

## Data Models

Stored_Room data shape:

The value under the sessionStorage key `seance-screen` is one JSON object:

```ts
type StoredRoom = {
  tok: string;  // Screen_Token
  room: string; // Room_Code
  game: string; // Game_Id: "spirit-board" or "ghost-run"
};
```

The key and the type live in `kit/sync/end-stored-room.ts` as `STORE_KEY` and `StoredRoom`. `clients/screen/shell.ts` imports them, so the Picker can import them without pulling in the Screen shell.

Changes in `clients/screen/shell.ts`:

- `startScreenShell` takes a new option `gameId: string`. Each game screen entry passes its Game_Id.
- `createStore(storage)` takes `gameId`. Its `set(v)` writes `{ tok, room, game: gameId }`. Its `get()` still returns `{ tok, room }` to the kit, so `kit/sync/screen-link.ts` does not change.
- A new function `readStoredGame(storage): string | null` returns the raw `game` field, or null when there is no Stored_Room or no `game` field.

## Helper: endStoredRoom

File: `kit/sync/end-stored-room.ts`.

```ts
export function endStoredRoom(opts: {
  storage: Pick<Storage, "getItem" | "removeItem">;
  url: string;                              // ".../ws"
  openSocket: (url: string) => SocketLike;  // same shape as kit/sync
}): void;
```

Steps, in order:

1. Read `STORE_KEY`. If there is no value, or the value does not parse to a `StoredRoom` with a `tok`, return.
2. Call `storage.removeItem(STORE_KEY)` at once, so a reload does not see the old room.
3. Open one socket with `openSocket(url)`. On `open`, send `encode({ type: "close-room", tok })` from `kit/sync/messages.ts`, then call `close()`.
4. Ignore `error` and `close`. If the socket never opens, the server removes the room after its grace period.

Wrap steps 1 to 3 in try/catch. A blocked storage or a failed socket must not stop the Picker.

## Requirement 1: Each game starts with its own room

Files and functions:

- `clients/screen/shell.ts`, `startScreenShell`: read `readStoredGame` before the link starts. If the stored `game` is not `gameId` (or the field is missing), call `link.start("new")`. Otherwise call `link.start("auto")`. The existing `?new=1` path keeps working.
- `clients/screen/shell.ts`, `createStore`: write `game` on `set` (see the data shape above).
- `clients/screen/main.ts` and the two game screen entries (`clients/screen/spirit-board.ts`, and the Ghost Run screen entry): pass `gameId`.
- `clients/picker/main.ts`: call `endStoredRoom` before `renderPicker`. `renderPicker` runs at once, so the cards show without waiting for the socket (criteria 4 to 6).
- `clients/picker/main.ts` imports `endStoredRoom` from `../../kit/sync/end-stored-room.ts`. It imports nothing from `games/`.

Criterion 6 needs no code: if the socket never opens, the cards stay and the server grace period removes the room.

Tests: `clients/screen/shell.test.ts` (new cases for the `game` check and the write of `game`), and `clients/picker/` (new test for `endStoredRoom`: removes the key, sends `close-room`, closes the socket).

## Requirement 2: Phone ended view for a closed room

Files and functions:

- `clients/phone/shell.ts`: `ROOM_CLOSED_TEXT` becomes `"The game ended"`.
- `clients/phone/shell.ts`, `showEnded(text, room)`: add a parameter `action: "join-again" | "front-page"`. For `front-page`, the button label is `"Back to the front page"` and its click sets `win.location.href = "/"`. The room-closed branch passes `front-page` and `kicked` and `replaced` keep `join-again`.
- `clients/phone/shell.ts`: the `ended` handler `ev.why === "room-closed"` passes `front-page`.

Tests: `clients/phone/shell.test.ts` checks criteria 1 to 4.

## Requirement 3: Ghost Run phones return to the lobby after a Screen reload

Files and functions:

- `games/ghost-run/host/round-host.ts`, `createRoundHost`: add `let lobbyAnnounced = false` and a helper `announceLobbyOnce()`. It broadcasts `{ k: "phase", ph: "lobby" }` when `!lobbyAnnounced`, then sets the flag. Call it from the `link.onStatus` handler when `s === "ready"`, and at creation when `link.status === "ready"`.
- `games/ghost-run/host/round-host.ts`, `start()`: no change. It already deals a round only after a Start press (criterion 4 holds today).
- `games/ghost-run/phone.ts`, the `link.on` handler: add an `ended` case. On `ev.e === "ended"`, set `ghostIndex = null` and call `stopSnagTimer()`. The `phase` lobby branch in `onMessage` already clears `ghostIndex` and shows Ready (criteria 2 holds today).

Tests: `games/ghost-run/host/round-host.test.ts` (new case: first `ready` broadcasts the lobby phase once), and `games/ghost-run/phone.test.ts` (new case: `ended` clears the held index, so the next joined shows Ready).

## Requirement 4: End line and grant line text

Files and functions:

- End line: the lines for ESCAPED come from one function that takes the Ghost_Count. Add a parameter `ghostCount: number` and return:
  - 1: `"The ghost is in the pocket. Still tied."`
  - 2: `"Both are in the pocket. Still tied."`
  - 3: `"All three in the pocket. Still tied."`
  - 4: `"All four in the pocket. Still tied."`
  - LOST stays `"The Shroud got the last ghost."`
  The End line text is built in `games/ghost-run/screen/frame.ts` (`endLabels`, the `line` field, now one fixed string for ESCAPED) and shown by `games/ghost-run/screen/end-view.ts`. `endLabels` gets the round's Ghost_Count, and the frame passes it. See Decision 3.
- Grant lines: `clients/phone/shell.ts`. Add a local copy of the debug rule: `isDebugOn(search: string): boolean` returns true when `new URLSearchParams(search).get("debug") === "1"`. Set `grantsEl.hidden = !isDebugOn(params)` where `grantsEl` is created. The `grantDots` path (Spirit Board) does not change (Decision 5). The four `grantLine` calls at `shell.ts` lines 375 to 377 do not change.

Tests: `games/ghost-run/screen/frame.test.ts` and `games/ghost-run/screen/end-view.test.ts` check the End line for count 1 and count 2 to 4. A new test in `clients/phone/shell.test.ts` checks that grant lines stay hidden without `debug=1` and show with it.

## Requirement 5: Favicon

Files:

- New file `clients/public/favicon.svg`: a ghost or planchette in `#d9b86a` on a `#07060a` square.
- Add `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` to the head of the seven index pages: `clients/picker/index.html`, `clients/screen/index.html`, `clients/phone/index.html`, `clients/spirit-board/index.html`, `clients/spirit-board/phone/index.html`, `clients/ghost-run/index.html`, `clients/ghost-run/phone/index.html`.
- Vite copies `clients/public/` to the root of `dist/` (`root: "clients"`, see the Vite notes). No config change.
- `server/static-files.ts`: check that the MIME map has `.svg` as `image/svg+xml`. Add the entry if it is missing.

Tests: a check in `server/` tests for `GET /favicon.svg` returning 200 and `image/svg+xml`. Criterion 5 is a browser check, done with Playwright console messages.

## Requirement 6: Ghost Run balance constants per ghost count

Files and functions:

- `games/ghost-run/constants.ts`: replace the three old `export const` lines with twelve scalar lines, one per name. Values: START_GAP_M_1 to _4 = 6, 6, 7, 6; SNAG_GAP_M_1 to _4 = -3.8, -3.4, -2.7, -1.5; CLEAN_PASS_GAP_M_1 to _4 = 0.75, 2.75, 4.75, 4.5.
- `games/ghost-run/rules/step.ts`: import the twelve names. Build three local lookups by count, for example `const START_GAP_BY_COUNT = [START_GAP_M_1, START_GAP_M_2, START_GAP_M_3, START_GAP_M_4]`. Index them with `ghostCount - 1`.
  - `newRound(count, …)`: `gap: START_GAP_BY_COUNT[count - 1]`.
  - Snag loop: add `SNAG_GAP_BY_COUNT[count - 1]` once per snag.
  - Clean wave: add `CLEAN_PASS_GAP_BY_COUNT[count - 1]`.

Tests:

| File | Old name | New name |
|---|---|---|
| `games/ghost-run/constants.test.ts` | `START_GAP_M`, `SNAG_GAP_M`, `CLEAN_PASS_GAP_M` (the three `expect` lines, currently 8 to 10 and 35 to 37) | the twelve names; check the values in criterion 2 |
| `games/ghost-run/rules/step.test.ts` | `it("adds SNAG_GAP_M once per snag: gap 10 with 2 snags becomes 4")` | `it("adds SNAG_GAP_M_4 once per snag for a 4-ghost round")`. Expected numbers are recomputed from the new value. |
| `games/ghost-run/rules/step.test.ts` | `it("adds CLEAN_PASS_GAP_M and counts one clean wave for a wave with no snag")` | `it("adds CLEAN_PASS_GAP_M_1 and counts one clean wave for a wave with no snag")`. The test uses a 1-ghost round. |
| `games/ghost-run/rules/step.test.ts` | `it("adds no CLEAN_PASS_GAP_M and counts no clean wave for a wave with a snag")` | `it("adds no CLEAN_PASS_GAP_M_1 and counts no clean wave for a wave with a snag")` |

The step tests also check the start gap of each count. Add one case per count.

## Requirement 7: MCP balance tools use the twelve constants

Files and functions:

- `tools/mcp/settings.ts`, `BALANCE_WHITELIST`: replace the three old entries with twelve. START_GAP_M_1 to _4 get `{ min: 1, max: 40 }`, SNAG_GAP_M_1 to _4 get `{ min: -10, max: 0 }`, and CLEAN_PASS_GAP_M_1 to _4 get `{ min: 0, max: 5 }`. The other five entries stay. Total: 17 names.
- `tools/mcp/server.ts`: the `set_game_setting` tool text names the twelve names in place of the three old names.
- `tools/mcp/override-hook.ts`: no change. It rewrites any `export const NAME = value;` line, so the twelve scalar lines work as they are. An old name in an override now fails with "is not an export const", which gives criterion 4 its error.
- `get_game_settings` and `ghost_run_simulate`: no code change expected. They read the whitelist and the constants module. Check during the task phase.

Tests (`tools/mcp/settings.test.ts`):

| Old name | New name |
|---|---|
| `it("has exactly eight names with their Requirement 4.3 ranges")` | `it("has exactly seventeen names with their Requirement 7.1 ranges")`. The expected object lists the twelve new names. |

Add cases for criteria 3 and 4 (a new name inside its range is stored; an old name returns an error and stores nothing).

## Correctness Properties

### Property 1: A Screen never reuses another game's room

**Validates: Requirements 1.2, 1.3**

A Screen that finds a Stored_Room with no `game` field, or with another Game_Id, closes it and makes a new Room. A Stored_Room with its own Game_Id is rejoined.
### Property 2: The Picker clears the stored room at once

**Validates: Requirements 1.4, 1.6**

The Picker removes the Stored_Room and shows the game cards without waiting for the server. If its WebSocket does not open, the cards still show.
### Property 3: A closed room sends the player to the front page

**Validates: Requirements 2.1, 2.2, 2.4**

After `room-closed`, the Ended_View shows "The game ended" and "Back to the front page", with no "Join again" button. After `kicked` or `replaced`, it shows the same view as before this spec.
### Property 4: A reloaded Screen sends phones back to the lobby

**Validates: Requirements 3.1, 3.2, 3.3**

The Round_Host broadcasts the lobby phase once when the link is first `ready`. A Game_Phone that gets it, or the `ended` event, clears its Ghost_Index.
### Property 5: A new Round_Host never deals on its own

**Validates: Requirements 3.4**

A Round_Host starts in the Lobby_Phase and deals no round before a Start press.
### Property 6: The End line follows the outcome and ghost count

**Validates: Requirements 4.1, 4.2, 4.3**

For ESCAPED, the End_View line depends on the Ghost_Count of 1, 2, 3 or 4. For LOST, it shows "The Shroud got the last ghost."
### Property 7: Grant lines show only in debug

**Validates: Requirements 4.4, 4.5**

The Phone_Shell shows no Grant_Line unless the page URL has `debug=1`.
### Property 8: The step uses the constants of the ghost count

**Validates: Requirements 6.4, 6.5, 6.6, 7.4**

The step function uses START_GAP_M_n, SNAG_GAP_M_n and CLEAN_PASS_GAP_M_n for the Ghost_Count n. `set_game_setting` rejects the three old names and stores no override.

## Error Handling

- `endStoredRoom`: storage and socket errors are caught. The Picker always shows its cards.
- Ghost Run phone: the `phase` and `ended` handlers only clear fields and views. They do not throw on a missing index.
- Override hook: a name that is not an `export const` line throws, as it does today.

## Testing Strategy

Example-based Vitest tests only. Each requirement lists the test files to change or add. After the edits, run `vitest --run`, `tsc --noEmit`, and the browser console check for the favicon (Requirement 5, criterion 5).

## Decisions

1. **Game_Id goes in the same sessionStorage value.** The field is `game`, next to `tok` and `room`. A Stored_Room with no `game` counts as another game, so it is ended.
2. **A mismatched Stored_Room calls `start("new")`.** That already sends `close-room` with the stored token, then creates a room (`kit/sync/screen-link.test.ts`). `kit/sync/screen-link.ts` does not change, so the `game` field is written by the shell, not the kit.
3. **The End line text lives in `games/ghost-run/screen/frame.ts`.** `endLabels` returns `line` (`"All four in the pocket. Still tied."` for ESCAPED). It takes the Ghost_Count, and the frame code that calls it passes the round's ghost count. `end-view.ts` only shows the text, and its test names the old line.
4. **The helper lives in `kit/sync/end-stored-room.ts`.** The Picker imports it. `STORE_KEY` moves there from `clients/screen/shell.ts`, so the Picker does not import the Screen shell.
5. **Only the grant text lines follow `debug=1`.** The grant dots of a game's `grantDots` option (Spirit Board) stay as they are. The phone shell gets its own `isDebugOn` copy, so `clients/phone` does not import `clients/screen`.
6. **The twelve constants are scalar lines.** `override-hook.ts` only rewrites scalar lines. The per-count lookup arrays live in `step.ts`, not in `constants.ts`, so the constants module keeps one value per line.
7. **The lobby phase broadcast happens once per Round_Host.** The `phase` message already reaches a Phone that rejoins. This adds one broadcast at the first `ready`, so a Phone that rejoins after a Screen reload gets the lobby view.
8. **Each new whitelist name keeps the range of the old name it replaces.** The MCP usage rule still says "eight" and this spec does not edit it. The older `ghost-run-rules` spec documents are not edited either.
