# Requirements Document

## Introduction

This spec wires Ghost Run end to end: a game spec, the screen Round_Host, the phone jump input, Phantom ghosts, the wire messages, the pages and a whole-game test. The screen and phone show only plain text and coloured boxes. Looks, canvas drawing and polish come in later specs.

The pure rules in `games/ghost-run/rules/` and the balance numbers in `games/ghost-run/constants.ts` come from ghost-run-rules and do not change here. The phone jump counter comes from ghost-run-flick. Phones send `v = [jump, modeCode]` through `kit/inputs/flick-input.ts`.

## Glossary

- **Screen**: The big shared display. It runs the Round_Host and owns the round state.
- **Phone**: A player's controller.
- **Phantom**: A fake phone that joins the room like a real phone and fills an empty seat.
- **Human_Ghost**: A ghost played by a connected human Phone.
- **Phantom_Ghost**: A ghost played by a Phantom.
- **Watcher**: A connected human who has no ghost in the round.
- **Ghost_Count**: The number of ghosts in a round. It is 4, because Phantoms fill every empty seat up to 4.
- **Round_Host**: The screen-side module in `games/ghost-run/host/` that owns the lobby, the round loop and the messages.
- **Tick**: One timer call of the Round_Host, every HOST_TICK_MS milliseconds.
- **DT_S**: The step length, 0.05 seconds. Each Tick runs `step(state, DT_S, jumps)` once.
- **Round_State**: The state returned by `newRound` and `step` in the rules.
- **Round_Clock**: `state.time` in Round_State, in round seconds. It is not wall time.
- **Jump_Counter**: The count `v[0]` in a Phone's flick input.
- **Baseline**: The last Jump_Counter the screen received from a Phone.
- **Jump_Event**: The rules input `{ ghost, time }`.
- **Snag_Message**: The private message `{k:"snag"}` sent to a Human_Ghost's Phone.
- **Host_Constants**: The file `games/ghost-run/host/host-constants.ts`. It holds HOST_TICK_MS, DT_S and PHANTOM_JOIN_LIMIT_MS.
- **Phantom_Join_Limit**: The longest time in PHANTOM_JOIN_LIMIT_MS that a Start press waits for its Phantoms to connect.
- **Lobby_Phase**: The state before a round starts and after Another run.
- **Ended_Phase**: The state after a round result, before Another run.
- **Another_Run_Button**: The screen button that returns the room to the Lobby_Phase.

## Requirements

### Requirement 1: Game spec file

**User Story:** As a developer, I want Ghost Run described in one spec file, so that the kit and a later checker can read its players, inputs and outputs.

#### Acceptance Criteria

1. THE game spec SHALL be the file `games/ghost-run/game.yaml`, and its top-level key `id` SHALL have the value `ghost-run`.
2. THE game spec SHALL declare `players` with `min` equal to 1 and `max` equal to 4.
3. THE game spec SHALL declare exactly one role, named `ghost`, and the `ghost` role SHALL have the single input `flick`.
4. THE game spec SHALL declare exactly one output, named `snag`, for the `ghost` role, and the `snag` output SHALL list exactly two values, `sound` and `screen flash`. Example test: parse `game.yaml`, check that the `snag` output lists exactly those two values.

### Requirement 2: Lobby, Start and Phantom seats

**User Story:** As a host, I want to start a round from the lobby with one or more players, so that a party or a solo run can begin.

#### Acceptance Criteria

1. WHILE the Round_Host is in the Lobby_Phase, THE Round_Host SHALL show on the Screen, as text, the number of connected human Phones, and SHALL update that number when a human Phone connects or disconnects.
2. WHEN the Start button on the Screen is pressed with at least one connected human Phone and the room link ready, THE Round_Host SHALL start a round. The room link is ready when the Screen is connected to the room and the room code has been issued. Example: one human Phone and a Start press start a round with 3 Phantom_Ghosts.
3. IF the Start button is pressed with no connected human Phone, or while the room link is not ready, THEN THE Round_Host SHALL ignore the press, send no messages, create no Phantoms, and stay in the Lobby_Phase.
4. WHEN a round starts, THE Round_Host SHALL assign the first 4 connected human Phones, ordered by ascending slot number, to Human_Ghosts at ghost indices 0 up to 3, one Phone per index. The slot number is the seat number the room gave each Phone when it joined. Example: with 2 human Phones in slots 2 and 5, they are ghosts 0 and 1.
5. WHEN a Start press is accepted with fewer than 4 connected human Phones, THE Round_Host SHALL create one Phantom for each ghost index from the number of human Phones up to 3, and SHALL join each Phantom to the room code with the name returned by the phantom namer for that index, so that Ghost_Count is 4.
6. WHILE Phantoms of a Start press are joining, IF they do not all connect within PHANTOM_JOIN_LIMIT_MS milliseconds of that Start press, THEN THE Round_Host SHALL remove every Phantom of that Start press from the room, leave the round unstarted, return to the Lobby_Phase, and show, as text, a message indicating that the Phantoms failed to join, until the next Start press.
7. WHEN a round starts with more than 4 connected human Phones, THE Round_Host SHALL send the message `{k:"watch"}` once to each human Phone that has no ghost.
8. WHEN every Phantom of a Start press has connected, THE Round_Host SHALL start the round.
9. WHILE Phantoms of a Start press are joining, WHEN the Start button is pressed, THE Round_Host SHALL ignore the press.

### Requirement 3: Round clock, step loop and end

**User Story:** As a player, I want the round to run on a fixed clock and end with a clear result on the screen, so that the team knows whether the ghosts escaped.

#### Acceptance Criteria

1. WHEN a round starts, THE Round_Host SHALL draw `seed = Math.floor(random() * 2 ** 32)` from the injected random source, SHALL create the Round_State with `newRound(4, seed)`, and SHALL lock the room until the Another_Run_Button is pressed in the Ended_Phase.
2. WHILE a round is in play, THE Round_Host SHALL call `step(state, DT_S, jumps)` once per Tick, where DT_S is 0.05 seconds and the Tick period is HOST_TICK_MS, which is 50 ms.
3. WHEN a Tick runs late, THE Round_Host SHALL call `step` once for that Tick with DT_S, and SHALL NOT call `step` for the time the Tick missed. THE Round_Host SHALL advance the Round_Clock only by `step` calls. Example test: with a fake clock that jumps 500 ms between two Ticks, the second Tick makes exactly one `step` call with DT_S of 0.05 s, and the Round_Clock advances by 0.05 s.
4. WHEN a step returns a Round_State whose result is not null, THE Round_Host SHALL make no further `step` calls and SHALL enter the Ended_Phase.
5. WHILE the Ended_Phase is active, THE Screen SHALL show as text the outcome (ESCAPED or LOST), the distance in metres, the clean waves count and the snags count, using the values of the Round_Result, and SHALL show the Another_Run_Button.
6. WHILE a round is in play, THE Screen SHALL show as text the Round_Clock in seconds to two decimal places, the Gap in metres (`state.gap`) and the Distance in metres (`state.distance`), and SHALL NOT show the Another_Run_Button.
7. WHEN the Another_Run_Button is pressed in the Ended_Phase, THE Round_Host SHALL unlock the room, SHALL broadcast `{k:"phase", ph:"lobby"}` to all Phones, and SHALL enter the Lobby_Phase, as `playAgain` does in spirit-board.

### Requirement 4: Phone jump input

**User Story:** As a Human_Ghost player, I want each jump on my phone to count in the round, so that my ghost can clear the obstacles.

#### Acceptance Criteria

1. WHEN a Phone sends input `v`, THE Round_Host SHALL read the Jump_Counter as `v[0]` and SHALL ignore `v[1]` for counting.
2. IF a Phone's `v[0]` is not a non-negative integer, THEN THE Round_Host SHALL ignore that input and SHALL leave the Baseline and the last counter unchanged.
3. WHILE the Round_Host is in the Lobby_Phase or the Ended_Phase, WHEN a Phone sends a valid input (a `v[0]` that is a non-negative integer), THE Round_Host SHALL store the Jump_Counter as that Phone's Baseline and SHALL emit no Jump_Event.
4. WHEN a round starts, THE Round_Host SHALL set the last counter of each Human_Ghost to that Phone's Baseline, or to 0 when that Phone has never sent a valid input. The last counter is the Jump_Counter value that the round compares the next input against.
5. WHILE a round is in play, WHEN a Human_Ghost's Jump_Counter is higher than its last counter by N, where N is a whole number of at least 1, THE Round_Host SHALL emit N Jump_Events `{ ghost: k, time: state.time }`, where k is that Human_Ghost's ghost index and state.time is the Round_Clock as of the most recent Tick, and SHALL set that Human_Ghost's last counter and Baseline to the received Jump_Counter. Example: a last counter of 5 and a received Jump_Counter of 8 emit three Jump_Events with the same time, and the last counter becomes 8.
6. IF a Human_Ghost's Jump_Counter is not higher than its last counter, THEN THE Round_Host SHALL set that Human_Ghost's last counter and Baseline to the received Jump_Counter and SHALL emit no Jump_Event.
7. WHILE a round is in play and a Human_Ghost's Phone is disconnected, THE Round_Host SHALL emit no Jump_Event for that ghost and SHALL keep that ghost's index.
8. WHILE a round is in play, THE Round_Host SHALL ignore any input from a Watcher, so that the input neither emits a Jump_Event nor changes any Baseline or last counter.

### Requirement 5: Phantom ghost jumps

**User Story:** As a solo player, I want Phantom ghosts to jump with human-like timing, so that a round with few players is still a game.

#### Acceptance Criteria

1. WHEN a round starts, THE Round_Host SHALL draw one number r per Obstacle per Phantom_Ghost from the injected random source, with r in [0, 1). It SHALL iterate Obstacles in index order of `state.course` and, within each Obstacle, Phantom_Ghosts in ascending ghost index. It SHALL compute each jump as `phantomJump(t0, k, r)` from `games/ghost-run/rules/phantom.ts`, where t0 is that Obstacle's `t0` and k is that Phantom_Ghost's ghost index.
2. WHEN a round starts, THE Round_Host SHALL create exactly OBSTACLE_COUNT (20) Jump_Events per Phantom_Ghost, one for each Obstacle, each in the form `{ ghost: k, time }` where time is the value returned by the `phantomJump` call in criterion 1.
3. WHEN a Tick runs, THE Round_Host SHALL set end to the Round_Clock of the Round_State before that step plus DT_S, and SHALL pass to that Tick's `step` call every scheduled Phantom jump whose time is at or before end and that has not been passed in an earlier Tick. It SHALL pass each Phantom jump exactly once.
4. WHILE a round is in play, THE Round_Host SHALL ignore every message from a Phantom. It SHALL NOT treat such a message as a Phone input, SHALL NOT change any Baseline or Jump_Counter because of it, and SHALL NOT create a Jump_Event from it.

Why this is correct: a Phantom jump counted for a Wave has time within `jumpWindow` of its ghost, which is at or before `arrival + JUMP_WINDOW_S`. That is at or before the Wave's `closeTime`, because the last ghost's window closes at `closeTime` and every earlier ghost arrives sooner. The Tick that resolves the Wave ends at or after `closeTime`, so criterion 3 passes the jump to `step` no later than that Tick. `step` credits jumps before it resolves waves, so the jump is credited in time. A Phantom jump can land up to PHANTOM_ERROR_S (0.4 s) from its arrival, which is wider than JUMP_WINDOW_S (0.3 s), so some Phantom jumps fall outside their window and earn no credit.

### Requirement 6: Wire messages and phone output

**User Story:** As a player, I want my phone to show my ghost and warn me of a snag with sound and a screen flash, so that I know my role and my misses.

#### Acceptance Criteria

1. WHEN a round starts, THE Round_Host SHALL send the message `{k:"ghost-index", ghost: k, seats: 4}` once to the Phone of each Human_Ghost k, where seats is Ghost_Count.
2. WHEN a step returns a Round_State whose resolved count is higher than the resolved count before that step, THE Round_Host SHALL, for each newly resolved Wave with obstacle index i, send one Snag_Message to the Phone of each Human_Ghost k where `credits[i][k]` is not true in that Round_State. A newly resolved Wave is one with an index from the earlier resolved count up to the new resolved count minus 1. THE Round_Host SHALL NOT send any Snag_Message to a Phantom_Ghost.
3. WHEN a step returns a Round_State with a non-null result, THE Round_Host SHALL broadcast the message `{k:"round-end", outcome, distance, cleanWaves, snags}` once to every connected Phone, where outcome is ESCAPED or LOST and the other values are the distance, cleanWaves and snags fields of that Round_Result.
4. WHEN a Phone receives `ghost-index`, THE Phone SHALL show the ghost index number as text and SHALL show a coloured box whose colour differs from the colours of the other three ghost indices.
5. WHEN a Phone receives a Snag_Message, THE Phone SHALL play one sound and show one flash of its own screen for that message, and SHALL NOT trigger any vibration or other haptic feedback.
6. IF a send returns "not sent", THEN THE Round_Host SHALL NOT send that same message to that same Phone again, and SHALL leave the Round_State unchanged by that failed send.
7. WHEN the Phone's "Touch to start" tap occurs, THE Phone SHALL begin sending its flick input as `v = [jump, modeCode]` through `kit/inputs/flick-input.ts`, where jump is the Jump_Counter.
8. WHILE no "Touch to start" tap has occurred on the Phone, THE Phone SHALL NOT send any flick input.

### Requirement 7: Pages, build and tests

**User Story:** As a developer, I want the new game served and tested like Spirit Board, so that Ghost Run can be played in a browser and checked in Node.

#### Acceptance Criteria

1. THE repository SHALL contain the Screen page `clients/ghost-run/index.html`, the Phone page `clients/ghost-run/phone/index.html`, the Screen start script `clients/screen/ghost-run.ts` and the Phone start script `clients/phone/ghost-run.ts`, and each page SHALL load its start script.
2. THE Vite config SHALL list `clients/ghost-run/index.html` and `clients/ghost-run/phone/index.html` as build inputs, so that the build output in `dist` serves the Screen page at `/ghost-run/` and the Phone page at `/ghost-run/phone/`.
3. THE Dev_Server and THE Prod_Server SHALL serve the Screen page at `/ghost-run/` and the Phone page at `/ghost-run/phone/` with the same routing that serves `/spirit-board/` and `/spirit-board/phone/`, so that a request to each of the two paths returns that page's HTML document.
4. THE stub files `games/ghost-run/screen.ts` and `games/ghost-run/phone.ts` SHALL render only text and coloured boxes, SHALL NOT create a `<canvas>` element or call any canvas API, and SHALL NOT import from `kit/look` or from any `look/` folder.
5. THE import test `tests/imports.test.ts` SHALL allow only the Screen start script `clients/screen/ghost-run.ts` to import `games/ghost-run/screen.ts`, and only the Phone start script `clients/phone/ghost-run.ts` to import `games/ghost-run/phone.ts`, and SHALL fail if any other file imports either stub.
6. THE import test `tests/imports.test.ts` SHALL allow files in `games/ghost-run/` to import `kit/lobby`, `kit/sync`, `kit/inputs`, `kit/outputs` and `kit/phantoms`, and SHALL NOT allow `kit/look` in that list. (Changed by the ghost-run-kit-look spec, 2026-11-26: `kit/look` is now allowed in that list, for the shared `kit/look/phone-kit.ts` only.)
7. THE spirit-board pages and the picker routing SHALL stay unchanged, so that a diff against the base commit is empty for `clients/spirit-board/`, `clients/screen/spirit-board.ts`, `clients/phone/spirit-board.ts` and the picker routing in `clients/picker/`.
8. THE file `tests/ghost-run.test.ts` SHALL play one full round in Node with a fake link that records sent messages and delivers received messages in memory, an injected clock that returns milliseconds and that the test advances by HOST_TICK_MS per Tick, an injected random source seeded by the test, and Phantom seats created by an injected factory, with no DOM and no real socket. Every ghost seat (ghost indices 0 to 3) SHALL be filled by either a Phantom from the factory or a fake human connected through the fake link, with at least one fake human. The round SHALL end with outcome ESCAPED or LOST within 10,000 Ticks.
9. THE test SHALL fail if any file in `games/ghost-run/host/` or `games/ghost-run/rules/` contains the whole word `document` or `window` anywhere in its text, comments included.
10. THE files in `games/ghost-run/rules/` (all files, including their tests) and `games/ghost-run/constants.ts` SHALL stay unchanged, so that a diff of those paths against the base commit is empty.

## Decisions

- The request asked for a phone buzz on snag. The steering forbids haptics for alerts sent by the screen, because iPhone has no vibrate and the iOS trick works only inside a tap. So the snag output is sound plus a screen flash.
- Phantoms take the ghost indices after the humans, so a solo round has the human at ghost 0 and Phantoms at ghosts 1 to 3.
- Ghost_Count is always 4, because Phantoms fill every empty seat, so `newRound(4, seed)` is always used.
- Phantoms join the room as real kit Phantoms, so the server cannot tell them from Phones. Their messages are ignored, and the screen creates their jumps.
- Phantom jumps are created on the screen, not received from Phantoms, because the rules need a jump time that the Phantom model chooses.
- Every counter a Phone sends updates its Baseline, also outside a round, but emits no events. This stops jumps from an earlier round being counted in the next round.
- A round uses one `step` per Tick and never catches up. A late timer slows the round clock.
- A Jump_Event takes `state.time` as of the last Tick, so it can be up to one Tick (0.05 s) late. That is well inside JUMP_WINDOW_S (0.3 s).
- The mode code `v[1]` is not used for counting, because taps and flicks both raise `v[0]`.
- If the screen's room link drops during a round, the round keeps stepping, and no phone jumps arrive until it reconnects.
- A Human_Ghost that reconnects gets no resend of `ghost-index` in this spec, and the screen does not answer state requests.
- The Round_Host sends `ghost-index`, `snag`, `round-end`, `watch` and the lobby `phase` message. No other phase broadcast is sent at round start.
- Tick period and Phantom_Join_Limit are chosen at design time and held in `host-constants.ts`.
- The rules constants stay as in ghost-run-rules, so the host-only numbers are not added to `constants.ts`.
- The import test change is limited to the two new start scripts and the games/ghost-run kit list. That list is the spirit-board list without kit/look.
- The name Ghost Run is used as given. The product steering names game 2 "The Possessed", as ghost-run-rules does, and the user resolves that name conflict.
