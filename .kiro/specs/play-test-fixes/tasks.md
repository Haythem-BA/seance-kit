# Implementation Plan: play-test-fixes

## Overview

The plan has seven build groups, one per area of the requirements, and a final checkpoint. Each build group has one sub-task that lists the files to change, the tests to update or add, and the requirements it covers.

Group 1 and group 2 change the balance constants and the MCP tools. Groups 3 and 4 make each game start with its own room and make the Picker end a stored room. Groups 5, 6 and 7 cover the phone text, the Ghost Run phone and screen fixes, and the favicon. They do not depend on each other.

No property-based tests are used, because the requirements name fixed values and fixed behaviour. No optional tasks are included. No test scans source text.

## Tasks

- [x] 1. Balance constants per ghost count
  - [x] 1.1 Replace the three balance constants with twelve per-count constants and update their tests
    - In `games/ghost-run/constants.ts`, replace `START_GAP_M`, `SNAG_GAP_M` and `CLEAN_PASS_GAP_M` with the twelve scalar lines `START_GAP_M_1` to `START_GAP_M_4`, `SNAG_GAP_M_1` to `SNAG_GAP_M_4` and `CLEAN_PASS_GAP_M_1` to `CLEAN_PASS_GAP_M_4`. Each line is `export const NAME = number;`. Values: start gaps 6, 6, 7, 6; snag gaps -3.8, -3.4, -2.7, -1.5; clean pass gaps 0.75, 2.75, 4.75, 4.5
    - In `games/ghost-run/rules/step.ts`, import the twelve names and build three lookup arrays by ghost count, for example `const START_GAP_BY_COUNT = [START_GAP_M_1, START_GAP_M_2, START_GAP_M_3, START_GAP_M_4];`. Index them with `ghostCount - 1`. Use them for the start gap of a new round, the snag loop, and the clean wave gain
    - In `games/ghost-run/constants.test.ts`, replace the three old `expect` lines with the twelve names and check the values in Requirement 6.2
    - In `games/ghost-run/rules/step.test.ts`, rename the three tests that name the old constants. Use `SNAG_GAP_M_4` for the snag test on a 4-ghost round and recompute its expected gap from the new value. Use `CLEAN_PASS_GAP_M_1` for the clean wave test on a 1-ghost round. Add one test per ghost count that checks the start gap of a new round
    - Run `vitest --run games/ghost-run` and confirm the tests pass
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_

- [x] 2. MCP whitelist and tool text for the twelve names
  - [x] 2.1 Replace the three old names in the MCP balance tools and their tests
    - In `tools/mcp/settings.ts`, replace the three old `BALANCE_WHITELIST` entries with twelve. The four start gap names use range 1 to 40, the four snag gap names use range -10 to 0, and the four clean pass names use range 0 to 5. Keep the other five entries unchanged
    - In `tools/mcp/server.ts`, change the `set_game_setting` tool text so it names the twelve names
    - In `tools/mcp/settings.test.ts`, change the count test to seventeen names and list the twelve new names with their ranges
    - Add a test that a name from the twelve inside its range is stored and reports the old and new values
    - Add a test that the three old names return an error result and store no override
    - `tools/mcp/override-hook.ts` does not change
    - Run `vitest --run tools/mcp` and confirm the tests pass
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.8, 7.9_

- [x] 3. Screen room per game
  - [x] 3.1 Store the Game_Id in the stored room and start a new room on a game change
    - Create `clients/screen/end-stored-room.ts` that exports `STORE_KEY` and the `StoredRoom` type with the fields `tok`, `room` and `game`
    - In `clients/screen/shell.ts`, import `STORE_KEY` and `StoredRoom` from `end-stored-room.ts`. Add a `gameId` option to `startScreenShell`. Make `createStore(storage, gameId)` write `game` on `set` and still return `{ tok, room }` from `get`. Add `readStoredGame(storage)` that returns the stored `game` value or null
    - In `startScreenShell`, when the stored `game` is not the own `gameId`, or is missing, call `link.start("new")`. Otherwise call `link.start("auto")`. Keep the existing `?new=1` path
    - In `clients/screen/main.ts`, `clients/screen/spirit-board.ts` and the Ghost Run screen entry, pass the Game_Id as `gameId`
    - `kit/sync/screen-link.ts` does not change
    - In `clients/screen/shell.test.ts`, add cases for a stored room with the same game, a stored room with another game, a stored room with no `game` field, and the `game` value written on `set`
    - Run `vitest --run clients/screen` and confirm the tests pass
    - _Requirements: 1.1, 1.2, 1.3_

- [x] 4. Picker ends a stored room
  - [x] 4.1 Add endStoredRoom and call it from the Picker
    - In `clients/screen/end-stored-room.ts`, add `endStoredRoom({ storage, url, openSocket })`. Read `STORE_KEY`. If there is no valid stored room, return. Remove the key at once. Open one socket. On `open`, send `close-room` with the stored token from `kit/sync/messages.ts`, then close the socket. Catch storage and socket errors
    - In `clients/picker/main.ts`, call `endStoredRoom` before `renderPicker`, so the game cards show without waiting for the socket. Import from `../screen/end-stored-room.ts`. Do not import from `games/`
    - Add `clients/picker/end-stored-room.test.ts`. Cover removal of the key before the socket opens, the `close-room` message with the stored token, the socket close, and a socket that never opens with the cards still shown
    - Run `vitest --run clients/picker clients/screen` and confirm the tests pass
    - _Requirements: 1.4, 1.5, 1.6_

- [ ] 5. Phone shell text, button and debug grant lines
  - [ ] 5.1 Change the room-closed ended view and hide grant lines unless debug is on
    - In `clients/phone/shell.ts`, set `ROOM_CLOSED_TEXT` to "The game ended"
    - In `showEnded`, add a parameter that selects `front-page` or `join-again`. For `room-closed`, show the button "Back to the front page", which sets the location to `/`, and no "Join again" button. For `kicked` and `replaced`, keep the text and the "Join again" button as they are
    - Add `isDebugOn(search)` that returns true when the `debug` query value is `1`. Set the hidden state of the grant line element from it, so the four grant lines at about lines 375 to 377 show only with `debug=1`. The grant dots of `grantDots` do not change
    - In `clients/phone/shell.test.ts`, add or update cases for the room-closed text, the single front-page button and its click target, the kicked and replaced views, and grant lines hidden without `debug=1` and shown with it
    - Run `vitest --run clients/phone` and confirm the tests pass
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 4.4, 4.5, 4.6_

- [ ] 6. Ghost Run lobby broadcast, phone reset and End line by ghost count
  - [ ] 6.1 Broadcast the lobby phase at first ready, clear the index on ended, and set the End line by count
    - In `games/ghost-run/host/round-host.ts`, add a flag and a helper that broadcasts `{ k: "phase", ph: "lobby" }` once. Call it when the link status is `ready` at creation and in the `onStatus` handler for `ready`. `start()` does not change
    - In `games/ghost-run/phone.ts`, in the `link.on` handler, on the `ended` event set the held Ghost_Index to null and stop the snag timer
    - In `games/ghost-run/screen/frame.ts`, change `endLabels` to take the ghost count. For ESCAPED return "The ghost is in the pocket. Still tied." for 1, "Both are in the pocket. Still tied." for 2, "All three in the pocket. Still tied." for 3, and "All four in the pocket. Still tied." for 4. Keep "The Shroud got the last ghost." for LOST. The frame passes the round's ghost count. `games/ghost-run/screen/end-view.ts` shows the text only
    - In `games/ghost-run/host/round-host.test.ts`, add a case where the first `ready` broadcasts the lobby phase once
    - In `games/ghost-run/phone.test.ts`, add a case where `ended` clears the held index so the next joined view is Ready
    - In `games/ghost-run/screen/frame.test.ts` and `games/ghost-run/screen/end-view.test.ts`, check the End line for count 1 and for counts 2 to 4, and replace the old "run" label expectations if they name the old line
    - Run `vitest --run games/ghost-run` and confirm the tests pass
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.6_

- [ ] 7. Favicon
  - [ ] 7.1 Add the favicon file, the icon link on each index page, and the server MIME check
    - Create `clients/public/favicon.svg` with a ghost or planchette drawn in `#d9b86a` on a `#07060a` square
    - Add `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` in the head of `clients/picker/index.html`, `clients/screen/index.html`, `clients/phone/index.html`, `clients/spirit-board/index.html`, `clients/spirit-board/phone/index.html`, `clients/ghost-run/index.html` and `clients/ghost-run/phone/index.html`
    - In `server/static-files.ts`, make sure `.svg` maps to `image/svg+xml`. Add the entry if it is missing
    - Add a test in `server/static-files.test.ts` that a GET for `/favicon.svg` returns status 200 and `Content-Type: image/svg+xml`. Create the file if it does not exist
    - Run `vitest --run server` and confirm the tests pass
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 8. Checkpoint
  - Run `npx tsc --noEmit` and confirm no type errors
  - Run `npx vitest --run` and confirm all tests pass
  - Ask the user if questions arise.

## Notes

- None of the tasks is optional. No sub-task is marked with `*`.
- Requirement 5.5 (no favicon 404 in the browser console) is a browser check. It is not a coding task, so no task covers it. Check it by hand on the dev server with the Playwright console tool.
- Requirement 1.6 is met by the server grace period when the Picker socket never opens. No extra code is needed for it beyond the Picker showing its cards.
- `.kiro/specs/ghost-run-rules/` and `.kiro/specs/ghost-run-balance/` are not edited.

## Decisions

1. Group 3 creates `clients/screen/end-stored-room.ts` with only `STORE_KEY` and `StoredRoom`. Group 4 adds `endStoredRoom` to the same file. The Picker then imports the helper without importing the Screen shell, and the group order stays 3 then 4.
2. The twelve per-count lookup arrays live in `games/ghost-run/rules/step.ts`, not in `constants.ts`. This keeps `constants.ts` to one scalar line per name, so the override hook still works.
3. The Picker helper test goes in a new file `clients/picker/end-stored-room.test.ts`. This keeps the helper tests apart from the existing picker tests.
4. The favicon server test goes in `server/static-files.test.ts`. The task creates the file when it does not exist.
5. The End line change stays in `frame.ts` as the design says. `end-view.ts` only shows the text.
6. Sub-task wording names the exact files and test names so a coding agent can start without reading the design again.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["4.1"] },
    { "id": 4, "tasks": ["5.1"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["7.1"] },
    { "id": 7, "tasks": ["8"] }
  ]
}
```
