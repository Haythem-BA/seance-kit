# Requirements Document

## Introduction

This spec launches Ghost Run to players. It makes five changes:

1. The picker lists Ghost Run as a live game that links to its page.
2. The server redirects the short Ghost Run addresses to the page addresses.
3. The Spirit Board lobby shows three short rule lines.
4. Two whole-round tests play Phantom-only rounds, one that ends ESCAPED and one that ends LOST.
5. The product and structure steering and the README use the name Ghost Run instead of "The Possessed".

The Ghost Run rules, Round_Host, Screen and Phone come from the earlier Ghost Run specs. This spec does not change them. Manual play on real phones is out of scope.

The checkpoint for this spec is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root.

## Glossary

- **Picker**: The game list page in `clients/picker/`. It shows one card for each entry in `clients/picker/games.ts`.
- **Game_Entry**: One object in the list exported from `clients/picker/games.ts`. Each Game_Entry has an `id`, `name`, `line`, `picture`, `status` and, for live games, an `href`.
- **Live_Card**: A Picker card for a Game_Entry with status "live". It renders as an `<a>` element whose `href` is the entry's `href`.
- **Coming_Soon_Card**: A Picker card for a Game_Entry with status "coming-soon". It has no link.
- **Static_Server**: The server file `server/static-files.ts`. It serves the built pages and applies the redirects in REDIRECTED_PATHS.
- **Redirected_Path**: A path listed in the `REDIRECTED_PATHS` set in `server/static-files.ts`.
- **Spirit_Board_Lobby**: The lobby view drawn by `games/spirit-board/screen/lobby-view.ts`.
- **Rule_Line**: One short line of text in the Spirit_Board_Lobby that tells the team how to play.
- **Task_Paragraph**: The paragraph with the class `task` in the Spirit_Board_Lobby. It holds the text "A spirit is here. Find its name before the candle dies."
- **Round_Host**: The object returned by `createRoundHost` in `games/ghost-run/host/round-host.ts`.
- **Phantom**: A fake Phone that the Screen runs in solo mode. A Phantom sends and receives messages like a real Phone.
- **Outcome**: The `outcome` field of the `round-end` message. It is either "ESCAPED" or "LOST".
- **Play_Again**: The `playAgain()` method of the Round_Host. The Screen's "Another run" button calls it after a round ends.
- **Outcome_Test_File**: The new test file `tests/ghost-run-outcomes.test.ts`.
- **Max_Ticks**: The tick limit of 10000 used by `tests/ghost-run.test.ts`. A round that does not end within Max_Ticks fails the test.
- **Steering_Docs**: The files `.kiro/steering/product.md`, `.kiro/steering/structure.md` and every other `.kiro/steering/*.md` file, together with `README.md`.

## Requirements

### Requirement 1: Ghost Run live in the picker

**User Story:** As a player, I want Ghost Run to be a live card in the picker, so that I can open the game from the game list.

#### Acceptance Criteria

1. THE Game_Entry with id "ghost-run" in `clients/picker/games.ts` SHALL have status "live" and href "/ghost-run/".
2. THE Game_Entry with id "ghost-run" SHALL keep its `name`, `line` and `picture` unchanged.
3. THE Game_Entry with id "ghost-run" SHALL stay the second entry in the list, after the Spirit Board entry.
4. WHEN the Picker renders the list from `clients/picker/games.ts`, THE Picker SHALL render Ghost Run as a Live_Card, and SHALL render no Coming_Soon_Card for any Game_Entry.
5. WHEN the Picker renders the Ghost Run Live_Card, THE Live_Card SHALL be an `<a>` element with the class `card-live` and an `href` attribute of "/ghost-run/".
6. THE `clients/picker/games.test.ts` file SHALL assert that the Ghost Run entry has status "live" and href "/ghost-run/", and SHALL NOT assert that it has status "coming-soon".
7. THE `clients/picker/picker.test.ts` file SHALL include one test that renders a Live_Card for Ghost Run and checks that it is an `<a>` with href "/ghost-run/", and one test that checks that no Coming_Soon_Card is rendered for the Ghost Run entry.

### Requirement 2: Redirects for the Ghost Run pages

**User Story:** As a player, I want the short Ghost Run addresses to open the game pages, so that an address typed without the trailing slash still works.

#### Acceptance Criteria

1. WHEN a request for "/ghost-run" arrives, THE Static_Server SHALL respond with status 301 and a `Location` header of "/ghost-run/".
2. WHEN a request for "/ghost-run/phone" arrives, THE Static_Server SHALL respond with status 301 and a `Location` header of "/ghost-run/phone/".
3. WHEN a request for a Redirected_Path arrives with a query string, THE Static_Server SHALL keep the query string in the `Location` header. For example, "/ghost-run?room=ABCD" SHALL redirect to "/ghost-run/?room=ABCD".
4. THE Static_Server SHALL keep the existing Redirected_Paths "/phone", "/spirit-board" and "/spirit-board/phone", each with a 301 response and a `Location` header that adds a trailing slash.
5. WHEN a request for "/ghost-run/" or "/ghost-run/phone/" arrives, THE Static_Server SHALL serve the page with status 200 and SHALL NOT redirect it.
6. THE comment above `REDIRECTED_PATHS` in `server/static-files.ts` SHALL list every path in the set, including "/ghost-run" and "/ghost-run/phone".
7. THE `server/static-files.test.ts` file SHALL include one test for each of the requirements 2.1, 2.2, 2.3 and 2.5.

### Requirement 3: Rule lines in the Spirit Board lobby

**User Story:** As a player, I want the Spirit Board lobby to say what each part of the team does, so that the team knows its jobs before the round starts.

#### Acceptance Criteria

1. THE Spirit_Board_Lobby SHALL show three Rule_Lines with exactly these texts, in this order: "One of you reads the signs aloud.", "Another moves the pointer from what is said." and "Spell the ghost's name before the candle dies.".
2. THE Spirit_Board_Lobby SHALL place the three Rule_Lines in the left column after the Task_Paragraph and before the QR card.
3. THE Spirit_Board_Lobby SHALL draw each Rule_Line in the candle gold colour (`var(--c-gold)`) and the same font family and font size as the Task_Paragraph.
4. THE Spirit_Board_Lobby SHALL give each Rule_Line the class `rule-line`, and SHALL NOT give any Rule_Line the class `task`.
5. THE change SHALL NOT modify any file under `games/spirit-board/rules/`, so the Spirit Board game rules stay the same.
6. WHEN the Vitest run executes `games/spirit-board/screen/lobby-view.test.ts`, every existing test in that file SHALL pass without edits.
7. WHEN the Vitest run executes, every test file whose name contains "flash" SHALL pass without edits to that file.

### Requirement 4: Whole-round outcome tests

**User Story:** As a developer, I want tests that play one full ESCAPED round and one full LOST round with Phantoms, so that both outcomes are checked from start to end.

#### Acceptance Criteria

1. THE Outcome_Test_File SHALL play each round with Phantoms only, with no human Phone in the round.
2. THE Outcome_Test_File SHALL use the fake link, fake clock, fake scheduler, seeded random source and Phantom factory that `tests/ghost-run.test.ts` uses, and SHALL use no real timers, sockets or DOM.
3. IF the fakes used by `tests/ghost-run.test.ts` are not exported, THEN THE change SHALL move them into one helper file in `tests/helpers/` that both test files import, and every existing test in `tests/ghost-run.test.ts` SHALL keep passing.
4. WHEN the ESCAPED test plays its round, every Phantom SHALL jump in time at each obstacle, and the round SHALL end with the Outcome "ESCAPED".
5. WHEN the LOST test plays its round, no Phantom SHALL jump, and the round SHALL end with the Outcome "LOST" when the gap reaches 0.
6. WHEN each test plays its round, THE test SHALL assert that the round ends within Max_Ticks.
7. WHEN each test plays its round, THE test SHALL assert that exactly one `round-end` message is broadcast and that its `outcome` field equals the expected Outcome.
8. WHEN the LOST test has received its `round-end` message, THE test SHALL call Play_Again, and THE Round_Host SHALL broadcast a `phase` message with `ph` set to "lobby".
9. WHEN the LOST test calls `start()` after Play_Again, THE Round_Host SHALL return "waiting" (Phantoms still joining), SHALL send a new `ghost-index` message to the human seat, and SHALL end the new round with an Outcome, so that the total count of `round-end` messages becomes 2.
10. WHEN the Outcome_Test_File runs twice in the same environment, THE two runs SHALL produce the same Outcomes and the same tick counts for each round.

### Requirement 5: Steering and README use the name Ghost Run

**User Story:** As a maintainer, I want the steering docs and README to name game 2 Ghost Run and describe how it plays, so that the docs match the game that ships.

#### Acceptance Criteria

1. THE heading "## Game 2: The Possessed (short but complete)" in `.kiro/steering/product.md` SHALL be replaced with "## Game 2: Ghost Run".
2. THE Game 2 section in `.kiro/steering/product.md` SHALL describe, in this order: a team of up to 4 ghosts runs in a row on a thread; each player flicks the phone up to jump each obstacle in turn; a missed jump snags the whole team; a round lasts 60 s; reaching the door is ESCAPED; being caught by the Shroud is LOST.
3. THE Game 2 section in `.kiro/steering/product.md` SHALL NOT keep the bullets about a secretly possessed player or the "OPEN" list.
4. THE line `the-possessed/     same shape as spirit-board/` in `.kiro/steering/structure.md` SHALL become `ghost-run/` with the same description.
5. THE line "Game folder name = game id" in `.kiro/steering/structure.md` SHALL list `spirit-board` and `ghost-run` as the examples.
6. WHEN a case-insensitive search for "possessed" runs over `README.md` and every file in `.kiro/steering/`, THE search SHALL find no match.
7. THE change SHALL NOT modify any file under `.kiro/specs/`.
8. WHEN all requirements in this spec are built, `npx tsc --noEmit` SHALL exit with code 0 and `npx vitest --run` SHALL exit with code 0.

## Decisions

- **Five requirements, examples only.** The brief asks for no property tests. Each build item is a fixed example, and the outcome tests are deterministic runs, so every criterion is an example test.
- **Picker order.** Ghost Run stays second in `games.ts`. The existing test already expects this order.
- **Spirit Board hint line.** The Spirit Board lobby has no element called a hint line. The brief's "hint line" is taken to mean the Task_Paragraph, so the Rule_Lines copy its font and size.
- **Rule_Line class.** The new lines use the class `rule-line`, not `task`. `lobby-view.test.ts` checks that exactly one element has the class `task`, so reusing that class would break it.
- **Rule_Line placement.** The lines go after the Task_Paragraph and before the QR card. This is the simplest place in the existing left column.
- **Fakes shared only if needed.** The outcome tests reuse the fakes from `tests/ghost-run.test.ts`. A shared helper file is created only if those fakes are not exported.
- **Play_Again is tested once.** Only the LOST test checks the Play_Again path. One check of the fresh-round path is enough for this launch.
- **Steering Game 2 text.** The brief describes Ghost Run in full, so the old bullets about a possessed player and the "OPEN" list are removed. They describe a hidden-role game that is not part of Ghost Run.
- **Test fixture names left as they are.** `tests/imports.test.ts` uses the old folder name `the-possessed` in its test strings for the import rule. These are test inputs, not docs, and the brief limits this item to docs and steering. The rule test does not depend on the real folder, so the test keeps passing.
- **Other specs untouched.** Several files under `.kiro/specs/` still say "Possessed". Requirement 5.7 keeps them unchanged, as the brief asks.
- **Name.** The name "Ghost Run" is used as given in the brief. This spec applies it to the steering and README docs.
- **Checkpoint commands.** The checkpoint runs `npx tsc --noEmit` and `npx vitest --run` once, from the workspace root, in single-run mode. No watch mode is used.
