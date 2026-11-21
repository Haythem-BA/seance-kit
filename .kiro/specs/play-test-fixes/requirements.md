# Requirements Document

## Introduction

This spec fixes seven problems that a play test found in Séance Kit: stale rooms between games (Requirement 1), the phone ended text (2), a stuck Ghost Run round after a Screen reload (3), two text fixes (4), a missing favicon (5), the Ghost Run balance table (6), and the MCP balance tools that read that table (7).

This spec changes no Spirit Board rule and adds no npm package. Existing tests that name the old constants or the old strings are updated. `.kiro/specs/ghost-run-balance/balance-after.md` and the other balance files are not changed.

## Glossary

- **Screen**: The big shared display (lobby-sync glossary).
- **Phone**: A player's controller.
- **Picker**: The game picker page at `/` (`clients/picker/`).
- **Room**: A Room on the server, with a Room_Code and a Screen_Token (controller-protocol steering).
- **Game_Id**: The game folder name, `spirit-board` or `ghost-run`.
- **Stored_Room**: The value under the sessionStorage key `seance-screen`. Its fields are `tok` (the Screen_Token), `room` (the Room_Code) and `game` (the Game_Id).
- **Ended_View**: The section of the Phone_Shell that shows when a Room ends for a Phone.
- **Round_Host**: The Ghost Run host on the Screen (`games/ghost-run/host/round-host.ts`).
- **Lobby_Phase**: The Round_Host phase `lobby`.
- **Ghost_Count**: The number of ghosts in a round, from 1 to 4. It counts the human Phones and the Phantoms that joined.
- **Balance_Constant**: One of the twelve per-count constants listed in Requirement 6.
- **Grant_Line**: A text line on the Phone that shows one grant: "Tilt: ...", "Shake: ...", "Wake lock: ..." or "Sound: ...".
- **Favicon**: The file `clients/public/favicon.svg`.
- **Balance_Whitelist**: The `BALANCE_WHITELIST` object in `tools/mcp/settings.ts`.

## Requirements

### Requirement 1: Each game starts with its own room

**User Story:** As a host, I want each game page to start with its own room, so that phones from an earlier game do not stay stuck on a closed room.

#### Acceptance Criteria

1. THE Screen SHALL store its Game_Id in the Stored_Room as the field `game`, next to `tok` and `room`.
2. WHEN a Screen page loads and the Stored_Room has no `game` field or a `game` value other than its own Game_Id, THE Screen SHALL send `close-room` with the stored Screen_Token and then create a new Room with a new Room_Code.
3. WHEN a Screen page loads and the Stored_Room has the same Game_Id as its own, THE Screen SHALL rejoin the stored Room with `screen-rejoin`.
4. WHEN the Picker loads and a Stored_Room exists, THE Picker SHALL read the stored Screen_Token, remove the Stored_Room, and show the game cards without waiting for the server.
5. WHEN the Picker has read a stored Screen_Token, THE Picker SHALL open one WebSocket, send `close-room` with that token once the socket opens, and then close the socket.
6. IF the Picker's WebSocket does not open, THEN THE Picker SHALL keep showing the game cards, and the server SHALL remove that Room after its grace period.

### Requirement 2: Phone ended view for a closed room

**User Story:** As a player, I want a clear way back to the front page when the game ends, so that I can pick another game.

#### Acceptance Criteria

1. WHEN a Phone receives the notice `room-closed`, THE Phone_Shell SHALL show the text "The game ended" in the Ended_View.
2. WHEN a Phone receives the notice `room-closed`, THE Ended_View SHALL show one button labelled "Back to the front page" and no "Join again" button.
3. WHEN a player presses "Back to the front page", THE Phone SHALL open the URL `/`.
4. WHEN a Phone receives the notice `kicked` or `replaced`, THE Ended_View SHALL show the same text and the "Join again" button as before this spec.
5. THE tests in `clients/phone/shell.test.ts` SHALL check criteria 1 to 4.

### Requirement 3: Ghost Run phones return to the lobby after a Screen reload

**User Story:** As a player, I want my phone to return to the lobby when the Screen reloads in the middle of a round, so that I am not stuck on a round view.

#### Acceptance Criteria

1. WHEN the Screen link first reports status `ready` after the Round_Host is created, THE Round_Host SHALL broadcast `{ k: "phase", ph: "lobby" }` once.
2. WHEN a Game_Phone receives the message `{ k: "phase", ph: "lobby" }`, THE Game_Phone SHALL clear its held Ghost_Index and show the Ready view.
3. WHEN the Phone_Shell reports the `ended` event to the Game_Phone, THE Game_Phone SHALL clear its held Ghost_Index.
4. WHEN a Round_Host is created, THE Round_Host SHALL start in the Lobby_Phase and SHALL NOT deal a round before a Start press.
5. THE tests in `games/ghost-run/host/round-host.test.ts` SHALL check criterion 1, and the unit tests next to `games/ghost-run/phone.ts` SHALL check criteria 2 and 3.

### Requirement 4: End line and grant line text

**User Story:** As a player, I want the End line to name the right number of ghosts and the phone to hide debug text, so that the screen reads correctly and the phone stays quiet.

#### Acceptance Criteria

1. WHILE the Round_Host phase is `ended` with outcome ESCAPED and the Ghost_Count is 1, THE End_View SHALL show the line "The ghost is in the pocket. Still tied."
2. WHILE the Round_Host phase is `ended` with outcome ESCAPED and the Ghost_Count is 2, 3 or 4, THE End_View SHALL show "Both are in the pocket. Still tied.", "All three in the pocket. Still tied." or "All four in the pocket. Still tied."
3. WHILE the Round_Host phase is `ended` with outcome LOST, THE End_View SHALL show the line "The Shroud got the last ghost.", as before.
4. WHILE the page URL does not have `debug=1` in its query string, THE Phone_Shell SHALL NOT show any Grant_Line.
5. WHILE the page URL has `debug=1` in its query string, THE Phone_Shell SHALL show the Grant_Lines as before.
6. THE tests in `games/ghost-run/screen/frame.test.ts` and `games/ghost-run/screen/end-view.test.ts` SHALL check the End line for Ghost_Count 1 and for Ghost_Count 2 to 4.

### Requirement 5: Favicon

**User Story:** As a player, I want each page to show an icon in the browser tab, so that the favicon request no longer fails with 404.

#### Acceptance Criteria

1. THE project SHALL contain the file `clients/public/favicon.svg`, an SVG of a ghost or planchette drawn in gold `#d9b86a` on a `#07060a` square.
2. THE picker, screen, phone, spirit-board, spirit-board/phone, ghost-run and ghost-run/phone index pages SHALL each contain `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` in their head.
3. WHEN the Vite build runs, THE build SHALL copy the Favicon to `dist/favicon.svg`.
4. WHEN the production Server receives a GET request for `/favicon.svg`, THE Server SHALL reply with status 200 and `Content-Type: image/svg+xml`.
5. WHEN the picker page loads in a browser, THE browser console SHALL show no 404 for a favicon request.

### Requirement 6: Ghost Run balance constants per ghost count

**User Story:** As a play tester, I want the start gap, snag cost and clean pass gain to depend on the number of ghosts, so that each team size gets the balance from the report.

#### Acceptance Criteria

1. THE constants module SHALL export twelve numeric constants: START_GAP_M_1 to START_GAP_M_4, SNAG_GAP_M_1 to SNAG_GAP_M_4, and CLEAN_PASS_GAP_M_1 to CLEAN_PASS_GAP_M_4.
2. THE constants module SHALL set START_GAP_M_1 to START_GAP_M_4 to 6, 6, 7 and 6; SNAG_GAP_M_1 to SNAG_GAP_M_4 to -3.8, -3.4, -2.7 and -1.5; and CLEAN_PASS_GAP_M_1 to CLEAN_PASS_GAP_M_4 to 0.75, 2.75, 4.75 and 4.5.
3. THE constants module SHALL declare each of the twelve constants as one line `export const NAME = number;`, with no array and no object.
4. WHEN a round starts with Ghost_Count n, THE step function SHALL set the Gap to START_GAP_M_n.
5. WHEN a Wave is resolved, THE step function SHALL add SNAG_GAP_M_n to the Gap once for each Snag in that Wave, where n is the Ghost_Count of the round.
6. WHEN a Wave is resolved with no Snag, THE step function SHALL add CLEAN_PASS_GAP_M_n to the Gap, where n is the Ghost_Count of the round.
7. THE tests in `games/ghost-run/constants.test.ts` and `games/ghost-run/rules/step.test.ts` SHALL name the twelve constants in place of START_GAP_M, SNAG_GAP_M and CLEAN_PASS_GAP_M, and SHALL check the values in criterion 2.

### Requirement 7: MCP balance tools use the twelve constants

**User Story:** As a play tester, I want the Kiro MCP tools to read and change the per-count constants, so that I can tune balance from Kiro without editing the table.

#### Acceptance Criteria

1. THE Balance_Whitelist SHALL list START_GAP_M_1 to START_GAP_M_4 with the range 1 to 40, SNAG_GAP_M_1 to SNAG_GAP_M_4 with the range -10 to 0, and CLEAN_PASS_GAP_M_1 to CLEAN_PASS_GAP_M_4 with the range 0 to 5. These are the ranges of the three old names.
2. THE Balance_Whitelist SHALL keep the names and ranges of JUMP_WINDOW_S, GHOST_SPACING_S, BASE_SPEED_MPS, SNAG_SLOW_S and SNAG_SPEED_FACTOR unchanged.
3. WHEN `set_game_setting` is called with one of the twelve names and a value inside that name's range, THE MCP_Server SHALL store the Setting_Override and report the old and new values.
4. IF `set_game_setting` is called with START_GAP_M, SNAG_GAP_M or CLEAN_PASS_GAP_M, THEN THE MCP_Server SHALL return an error result and store no Setting_Override.
5. WHEN `get_game_settings` is called, THE MCP_Server SHALL list the twelve Balance_Constant names with their values, and SHALL NOT list START_GAP_M, SNAG_GAP_M or CLEAN_PASS_GAP_M.
6. WHEN the override hook loads `games/ghost-run/constants.ts` with a Setting_Override, THE override hook SHALL replace the value of the matching scalar `export const` line in memory, and the file on disk SHALL NOT change.
7. WHEN `ghost_run_simulate` or `ghost_run_balance_report` runs, THE simulation SHALL use the Balance_Constant for each Ghost_Count it simulates, with any Setting_Override applied.
8. THE `set_game_setting` tool text in `tools/mcp/server.ts` SHALL name the twelve names in place of the three old names.
9. THE tests in `tools/mcp/` SHALL pass with the twelve names and SHALL check criteria 3 and 4.

## Decisions

1. The Game_Id goes into the same sessionStorage value as a field `game`, next to `tok` and `room`. A Stored_Room with no `game` field counts as another game, so it is ended.
2. A Screen with a Stored_Room from another game calls the screen link's `start("new")`. That call already sends `close-room` with the stored token and then creates a new Room (`kit/sync/screen-link.test.ts`). `kit/sync` does not change.
3. The Picker reads the stored token and removes the Stored_Room in `clients/picker/main.ts`, through a helper in `clients/screen/end-stored-room.ts`. The Picker imports nothing from `games/`.
4. The Phone ended view changes only the room-closed text and button. `ROOM_CLOSED_TEXT` keeps its name and gets the value "The game ended". The "Back to the front page" button sets the location to `/`. Kicked and replaced stay as they are.
5. The Round_Host broadcasts the lobby phase once, at the first `ready` status after creation. That reaches the Phones that rejoined the Room after a Screen reload. `playAgain` already sends the same message.
6. The Game_Phone also clears its held Ghost_Index on the `ended` event. This stops a Phone that moves to a new Room from opening the Play view with an old index.
7. The debug rule for grant lines is `debug=1` in the query string, the same rule as `isDebugOn` in `clients/screen/delay-panel.ts`. The Phone_Shell gets its own small copy of that rule, so `clients/phone` does not import from `clients/screen`. The grant dots of a game's `grantDots` option are not covered, because the request names the text lines only.
8. `endLabels` takes the Ghost_Count as a parameter, and the End_View passes the round's ghost count. The words "Still tied." stay for ESCAPED. Ghost_Count 2 reads "Both are in the pocket." because "All two" is not natural English.
9. The Favicon uses gold `#d9b86a` (`--gold` in `clients/picker/picker.css`) on `#07060a` (`--room`). Vite copies `clients/public` to the root of `dist/`, and `server/static-files.ts` serves any file in `dist/` at its own path.
10. The twelve constants are scalar lines, not arrays, because `tools/mcp/override-hook.ts` rewrites only scalar lines. `step.ts` picks the constant with `state.ghostCount`. The values come from `balance-after.md` Option 2. This spec runs no new simulation.
11. Each new whitelist name keeps the range of the old name it replaces. The count of settings in the tool text changes with the whitelist. The MCP usage rule still says "eight" balance settings, and this spec does not edit that rule.
12. The older spec documents under `.kiro/specs/ghost-run-rules/` still name the three old constants. This spec does not edit them.
