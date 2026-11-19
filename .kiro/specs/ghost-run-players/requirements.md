# Requirements Document

## Introduction

This spec makes five changes to Ghost Run so that the people who joined are the ghosts:

1. The round has one ghost for each joined player, from 1 to 4 ghosts. Phantoms are not used in normal play.
2. Whole-round tests show that a round ends ESCAPED at 1, 2, 3 and 4 ghosts when every ghost jumps in time.
3. A `?phantoms=N` switch on the Screen page adds Phantoms for tests and demos.
4. The lobby hint, the seat labels and the Start control follow whether the players joined or Phantoms are on.
5. A Screen reload no longer leaves the room locked after a round.

The Ghost Run rules and balance numbers in `games/ghost-run/constants.ts` do not change. The only new rule-level check is the set of count tests in Requirement 2. Manual play on real phones and the "480 run" text on the end screen are out of scope.

The checkpoint for this spec is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root.

## Glossary

- **Ghost_Run**: The game whose code lives in `games/ghost-run/`.
- **Screen**: The big shared display page for Ghost Run. It runs the Round_Host and draws the lobby and the round.
- **Phone**: A player's controller. A Phone joins the room with a code and a name.
- **Phantom**: A fake Phone that runs inside the Round_Host. It sends and receives messages like a real Phone. Phantoms are used for tests and demos only.
- **Seat**: One of the 4 places in a round. Each Seat is a Human_Seat, a Phantom_Seat or an Empty_Seat.
- **Human_Seat**: A Seat filled by a joined Phone.
- **Phantom_Seat**: A Seat filled by a Phantom.
- **Empty_Seat**: A Seat with neither a Phone nor a Phantom.
- **Ghost_Count**: The number of ghosts in a round. It equals the number of Human_Seats plus the number of Phantom_Seats, and it is between 1 and 4.
- **Round_Host**: The object returned by `createRoundHost` in `games/ghost-run/host/round-host.ts`.
- **Phantoms_Option**: The `phantoms` option passed to `createRoundHost`. It holds an integer from 1 to 3 when the Screen URL has a valid `phantoms` value. It is absent otherwise.
- **Phantoms_Switch**: The `phantoms` query parameter on the Screen page URL, written `?phantoms=N`.
- **Start_Control**: The Start button on the Screen lobby.
- **Lobby_View**: The lobby drawn by `games/ghost-run/screen/lobby-view.ts`. It shows the seat row and the Lobby_Hint.
- **Lobby_Hint**: The line of text in the Lobby_View below the seat row.
- **Room_Link**: The link object that the Round_Host uses to lock, unlock and send messages to the room.
- **Reused_Room**: A room that the Screen rejoins after a reload, using the token kept in storage.
- **Max_Ticks**: The tick limit of 10000 used by `tests/ghost-run.test.ts`. A round that does not end within Max_Ticks fails the test.
- **Outcome**: The `outcome` field of the `round-end` message. It is either "ESCAPED" or "LOST".

## Requirements

### Requirement 1: Ghosts are the joined players

**User Story:** As a player, I want one ghost for each person who joined, so that the round matches the size of my team.

#### Acceptance Criteria

1. WHEN the Round_Host starts a round, THE Round_Host SHALL call `newRound` with the Ghost_Count as the seats argument and the round seed as the seed argument.
2. WHEN the Round_Host starts a round, THE Round_Host SHALL send a `ghost-index` message whose `seats` field equals the Ghost_Count.
3. WHILE the Phantoms_Option is absent, THE Round_Host SHALL create no Phantom_Seat in a round.
4. IF the Phantoms_Option is absent and the Round_Host has no Human_Seat, THEN THE Round_Host SHALL return "ignored" from `start()` and SHALL NOT start a round.
5. WHEN `newRound` receives a seats value below 1 or above 4, THE `newRound` function SHALL clamp the Ghost_Count to a value from 1 to 4.
6. WHEN the Screen draws a round, THE Screen SHALL draw one ghost for each ghost in the round and SHALL draw no other ghost.
7. WHEN the Screen names a ghost, THE Screen SHALL use the joined player's name for a Human_Seat and the text "Phantom" for a Phantom_Seat.

### Requirement 2: Solo is winnable

**User Story:** As a solo player, I want to win a round alone, so that I can practise before a party.

#### Acceptance Criteria

1. THE Ghost_Run balance values in `games/ghost-run/constants.ts` SHALL keep the values they have before this spec.
2. THE `tests/ghost-run-counts.test.ts` file SHALL contain one whole-round test for each Ghost_Count of 1, 2, 3 and 4.
3. WHEN a count test plays its round, THE test SHALL send a jump for every ghost at that ghost's arrival time for each obstacle, so that no ghost misses a jump.
4. WHEN a count test plays its round, THE test SHALL use a fixed random seed, a fake clock, a fake scheduler and a fake Room_Link, and SHALL use no real timers, sockets or DOM.
5. WHEN a count test plays its round, THE test SHALL assert that the round ends within Max_Ticks.
6. WHEN a count test plays its round, THE test SHALL assert that exactly one `round-end` message is broadcast and that its Outcome is "ESCAPED".

### Requirement 3: Phantoms behind a URL switch

**User Story:** As a tester or host, I want to add Phantoms to a round with a URL switch, so that I can play a full round with fewer people.

#### Acceptance Criteria

1. WHEN the Screen URL has a Phantoms_Switch with N an integer from 1 to 3, THE Screen SHALL pass a Phantoms_Option of N to `createRoundHost`.
2. IF the Screen URL has no `phantoms` parameter, or its value is 0, 4, or not an integer from 1 to 3, THEN THE Screen SHALL ignore the parameter and SHALL NOT pass a Phantoms_Option.
3. WHILE the Phantoms_Option is set, THE Round_Host SHALL fill Empty_Seats with Phantom_Seats until the number of Phantom_Seats equals the Phantoms_Option value or the Round_Host has 4 Seats filled, whichever comes first.
4. WHILE the Phantoms_Option is set, THE Round_Host SHALL NOT fill more Seats with Phantoms than 4 minus the number of Human_Seats.
5. WHILE the Phantoms_Option is set and the Round_Host has no Human_Seat, WHEN `start()` is called, THE Round_Host SHALL start the round and SHALL NOT return "ignored".
6. WHILE the Phantoms_Option is set and Phantoms have not all joined, THE Round_Host SHALL return "waiting" from `start()`, as it does today.
7. THE existing tests in `games/ghost-run/host/round-host.test.ts` and in `tests/ghost-run*.test.ts` that need Phantoms SHALL pass the Phantoms_Option, and every existing test in those files SHALL pass with its current assertions.

### Requirement 4: Lobby text and Start control

**User Story:** As a player, I want the lobby to say how many people can play and which seats are real, so that I know when the round can start.

#### Acceptance Criteria

1. THE Lobby_View SHALL show the Lobby_Hint with the text "1-4 players. Play solo to practise."
2. THE Lobby_View SHALL show the same Lobby_Hint whether or not the Phantoms_Option is set, and SHALL NOT show the text "Empty seats run as Phantoms · Press Start".
3. THE Lobby_View SHALL show a seat row with 4 seats.
4. WHILE the Phantoms_Option is absent, THE Lobby_View SHALL draw each Empty_Seat as empty and SHALL NOT label any seat "Phantom".
5. WHILE the Phantoms_Option is absent, THE Start_Control SHALL be disabled when no Human_Seat is filled.
6. WHILE the Phantoms_Option is absent, WHEN a Phone fills a Human_Seat, THE Start_Control SHALL be enabled.
7. WHILE the Phantoms_Option is set, THE Lobby_View SHALL label each Empty_Seat that will become a Phantom_Seat as "Phantom".
8. WHILE the Phantoms_Option is set, THE Start_Control SHALL be enabled, including when no Human_Seat is filled.
9. WHILE the Phantoms_Option is absent, THE lobby status text SHALL NOT say that empty seats run as Phantoms.

### Requirement 5: A reloaded Screen can reuse its locked room

**User Story:** As a player, I want my Phones to join again after the Screen reloads, so that a reload does not end the session.

#### Acceptance Criteria

1. WHEN the Round_Host starts in the lobby phase and the Room_Link is ready, THE Round_Host SHALL call `link.unlock()`.
2. WHEN the Round_Host starts in the lobby phase and the Room_Link becomes ready later, THE Round_Host SHALL call `link.unlock()` at that time.
3. WHEN a round starts, THE Round_Host SHALL call `link.lock()` in `deal()`, as it does today.
4. WHEN the Screen reloads and rejoins a Reused_Room that an earlier round locked, THE Room_Link SHALL accept joins from Phones for the lobby.
5. THE change for this requirement SHALL modify only files under `games/ghost-run/` and its tests, and SHALL NOT modify any file under `kit/` or `server/`.
6. THE Ghost Run host tests in `games/ghost-run/host/` SHALL include one test that a Reused_Room is unlocked when the lobby starts.

## Decisions

- **Balance numbers unchanged.** The rules already win at 1 to 4 ghosts, so no table of numbers per count is added.
- **Phantoms fill only the seats left after humans.** A player who joined is never replaced by a Phantom, and the total stays at 4 Seats.
- **Other `?phantoms` values are ignored.** Missing or 0 already means no Phantoms, and 4 would leave no seat for a player.
- **Reload fix in `games/ghost-run` only.** Spirit Board never calls lock or unlock, so the fix belongs in Ghost Run's Round_Host and `kit/` and `server/` stay unchanged.
- **No property-based tests.** The brief asks for fixed example tests only, and each criterion here is a deterministic example.
- **New test files.** `tests/ghost-run-counts.test.ts` holds the count tests, and one test goes in the Ghost Run host tests. This keeps the new round tests apart from `tests/ghost-run.test.ts`.
