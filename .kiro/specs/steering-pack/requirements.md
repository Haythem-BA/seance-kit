# Requirements Document

## Introduction

This spec adds a small set of steering files to `.kiro/steering/`. Kiro reads these files so that it writes code that fits this repo. The files cover four areas: the protocol between the Screen, the server and the Phones; the look and motion rules for the games; how to use the MCP tools; and short notes on three libraries (Vite, ws and Vitest).

Every fact in a steering file comes from the code. The author reads the code file first, then writes the fact and names the file it came from.

The steering files are documentation only. This spec does not change any code under `games/`, `kit/`, `server/`, `clients/` or `tools/`. The spec does not add a test, because each steering file is checked by reading it against the code.

The existing `realtime.md` steering file covers timing and the 30 Hz send rate. The new files link to it and do not repeat it.

## Glossary

- **Steering_File**: A Markdown file in `.kiro/steering/` that Kiro reads as context. Each one starts with a Front_Matter block.
- **Front_Matter**: The YAML block at the top of a Steering_File, between two `---` lines. It sets the `inclusion` mode and, for `fileMatch`, the `fileMatchPattern`.
- **Inclusion_Mode**: The value of `inclusion` in a Front_Matter. This spec uses `always` and `fileMatch`.
- **Controller_Protocol_Doc**: The Steering_File `controller-protocol.md`.
- **Look_Doc**: The Steering_File `look-and-motion.md`.
- **MCP_Usage_Doc**: The Steering_File `mcp-usage.md`.
- **Library_Doc**: A Steering_File named `lib-<name>.md`. This spec defines three: `lib-vite.md`, `lib-ws.md` and `lib-vitest.md`.
- **Context7**: The documentation lookup server. Kiro calls it with the tools `tool::context7::resolve-library-id` and `tool::context7::query-docs`.
- **Playwright_MCP**: The pinned `@playwright/mcp` server configured for Kiro. It loads pages from `localhost:5173`.
- **MCP_Server**: The `seance-kit` MCP server in `tools/mcp/`.
- **Simulate_Tool**: The `ghost_run_simulate` Tool of the MCP_Server.
- **Balance_Tool**: The `ghost_run_balance_report` Tool of the MCP_Server.
- **Settings_Tools**: The `get_game_settings` and `set_game_setting` Tools of the MCP_Server.
- **Screen**: The big shared display.
- **Phone**: A player's controller.
- **Phantom**: A fake Phone that runs in the same room as the real Phones. Solo mode creates Phantoms with the `?phantoms=N` query.
- **Room**: A group of one Screen and its Phones, identified by a room code.
- **Message_Type**: A `type` value of a message defined in `kit/sync/messages.ts`.
- **Flash_Guard**: The code that limits how often a flash can happen. In Spirit Board it is `games/spirit-board/look/flash-guard.ts`. In Ghost Run it is `games/ghost-run/look/flash.ts`.
- **Theme_File**: A `theme.ts` file in a game folder. It holds that game's colours and fonts.
- **Motion_File**: A `motion.ts` file in a game's `look/` folder. It holds that game's motion values.
- **Phone_Viewport**: The CSS width of a Phone's browser window, in pixels.
- **Realtime_Doc**: The existing Steering_File `realtime.md`.

## Requirements

### Requirement 1: Steering file set and front-matter

**User Story:** As a developer, I want a fixed set of steering files with clear front-matter, so that Kiro loads the right file for each kind of work.

#### Acceptance Criteria

1. THE steering pack SHALL contain exactly these new Steering_Files in `.kiro/steering/`: `controller-protocol.md`, `look-and-motion.md`, `mcp-usage.md`, `lib-vite.md`, `lib-ws.md` and `lib-vitest.md`.
2. WHEN a Steering_File is created, THE Steering_File SHALL start with a Front_Matter block between two `---` lines.
3. THE Controller_Protocol_Doc SHALL set `inclusion` to `fileMatch` with a `fileMatchPattern` that lists `kit/**/*.ts`, `server/**/*.ts`, `games/*/phone/**/*.ts` and `games/*/host/**/*.ts`.
4. THE Look_Doc SHALL set `inclusion` to `fileMatch` with a `fileMatchPattern` that lists `games/*/look/**/*.ts`, `games/*/screen/**/*.ts` and `games/*/theme.ts`.
5. THE MCP_Usage_Doc SHALL set `inclusion` to `always`.
6. WHEN the Library_Doc for Vite is created, THE `lib-vite.md` SHALL set `inclusion` to `fileMatch` with a `fileMatchPattern` that lists `vite.config.*` and `clients/**/*.ts`.
7. WHEN the Library_Doc for ws is created, THE `lib-ws.md` SHALL set `inclusion` to `fileMatch` with a `fileMatchPattern` that lists `server/**/*.ts` and `kit/sync/**/*.ts`.
8. WHEN the Library_Doc for Vitest is created, THE `lib-vitest.md` SHALL set `inclusion` to `fileMatch` with a `fileMatchPattern` that lists `**/*.test.ts`.
9. THE README SHALL contain a section titled "Steering" with one line for each Steering_File in this spec, and each line SHALL name the file and state its topic in one sentence.

### Requirement 2: Length and writing style

**User Story:** As a developer, I want short steering files in plain English, so that Kiro reads them quickly and I can review them in one sitting.

#### Acceptance Criteria

1. THE Controller_Protocol_Doc, THE Look_Doc and THE MCP_Usage_Doc SHALL each contain at most 60 lines, counted with the Front_Matter included.
2. THE Library_Doc for Vite, THE Library_Doc for ws and THE Library_Doc for Vitest SHALL each contain at most 40 lines, counted with the Front_Matter included.
3. THE Steering_Files SHALL use active voice and short sentences, and SHALL avoid the words "robust", "seamless" and "leverage".
4. WHEN a Steering_File states a fact about the code, THE Steering_File SHALL name the file path that the fact comes from, using a path that exists in the workspace.
5. THE Steering_Files SHALL NOT repeat any rule from the Realtime_Doc. WHEN a Steering_File touches timing or the send rate, THE Steering_File SHALL link to `realtime.md` instead.

### Requirement 3: Facts come from the code

**User Story:** As a developer, I want every statement in the steering files to match the code, so that Kiro does not learn outdated rules.

#### Acceptance Criteria

1. WHEN the Controller_Protocol_Doc lists Message_Types, THE Controller_Protocol_Doc SHALL list only Message_Types that are defined in `kit/sync/messages.ts`, and SHALL list every Message_Type that file defines.
2. WHEN the Look_Doc states a colour, THE Look_Doc SHALL name the Theme_File that holds the colour, and SHALL state no colour value that is absent from that Theme_File.
3. WHEN the Look_Doc states a motion value, THE Look_Doc SHALL name the Motion_File that holds the value, and SHALL state no motion value that is absent from that Motion_File.
4. WHEN the author writes a Steering_File, THE author SHALL read each named source file before stating a fact from it.
5. WHERE a fact in a Steering_File cannot be found in the code, THE author SHALL omit that fact from the Steering_File.

### Requirement 4: Controller protocol doc

**User Story:** As a developer, I want one note on how the Screen, the server and the Phones talk and how a Room lives, so that new game code uses the protocol correctly.

#### Acceptance Criteria

1. THE Controller_Protocol_Doc SHALL describe the message flow between the Screen, the server and the Phones, citing `kit/sync/messages.ts` and the server file that relays messages.
2. THE Controller_Protocol_Doc SHALL describe the room life cycle in this order: create, lock, unlock, and reuse on reload, citing the `kit/lobby/` code for each step.
3. WHEN a Phone sends a message addressed to one Phone, THE Controller_Protocol_Doc SHALL state that the server delivers it only to that Phone.
4. WHERE the page URL contains the `?phantoms=N` query, THE Controller_Protocol_Doc SHALL state that N Phantoms join the Room, citing the file that reads that query.
5. THE Controller_Protocol_Doc SHALL link to the Realtime_Doc for timing rules and SHALL NOT restate any timing rule from it.

### Requirement 5: Look and motion doc

**User Story:** As a developer, I want the flash safety rule and the look sources in one note, so that new visual effects follow the safety rule and the theme.

#### Acceptance Criteria

1. THE Look_Doc SHALL state the flash-limit safety rule that the Flash_Guard enforces, citing the Flash_Guard file for each game.
2. THE Look_Doc SHALL name the test file that sits next to each Flash_Guard file.
3. THE Look_Doc SHALL state that each game has its own look, and SHALL name the look folder of each game.
4. THE Look_Doc SHALL state that every colour comes from a Theme_File, and SHALL state that every motion value comes from a Motion_File.
5. WHEN the author writes the Phone layout section of the Look_Doc, THE author SHALL first confirm in the phone CSS or style code that the layout targets Phone_Viewport widths of 320 px to 390 px, and SHALL state that range only if the code confirms it.
6. WHEN the author finishes the Look_Doc, THE author SHALL open a Phone page on `localhost:5173` with Playwright_MCP and SHALL check the layout in Chrome at a 320 px and a 390 px Phone_Viewport, and SHALL record the result in the Decisions section.

### Requirement 6: MCP usage doc and library docs

**User Story:** As a developer, I want clear rules for the MCP tools and short library notes that match the pinned versions, so that Kiro calls the right tool and does not guess library APIs.

#### Acceptance Criteria

1. THE MCP_Usage_Doc SHALL state that the Simulate_Tool and the Balance_Tool run the balance checks, and that Kiro SHALL call one of them before it states any balance number.
2. THE MCP_Usage_Doc SHALL state that the Settings_Tools change game settings in memory only, that the change resets when the MCP_Server restarts, and that no tool writes a file.
3. THE MCP_Usage_Doc SHALL state that Kiro SHALL use Context7 through `tool::context7::query-docs` for library documentation before it uses an API that it is not sure of.
4. THE MCP_Usage_Doc SHALL state that Kiro SHALL use Playwright_MCP to take screenshots and read console output from pages on `localhost:5173`.
5. WHEN the author writes a Library_Doc, THE author SHALL call `tool::context7::resolve-library-id` and then `tool::context7::query-docs` for that library before writing any line of that Library_Doc.
6. THE Library_Doc for Vite, THE Library_Doc for ws and THE Library_Doc for Vitest SHALL each state the exact version from the root `package.json`, which is `vite` 8.3.8, `ws` 8.23.0 and `vitest` 5.1.0.
7. THE Library_Doc for Vite, THE Library_Doc for ws and THE Library_Doc for Vitest SHALL each list only the APIs that the repo code uses, and SHALL state that the content was checked with Context7.
8. WHEN a Library_Doc cites library documentation, THE Library_Doc SHALL use its own words and SHALL NOT quote more than 30 consecutive words from any source.

## Decisions

- **Feature spec, requirements first.** The user asked for `requirements.md` only, so design and tasks come in a later step.
- **No test.** The steering files are docs. Each one is checked by reading it against the named source files. The spec adds no Vitest test and no property-based test.
- **Six requirements.** Requirements 1 and 2 cover the file set and format. Requirement 3 covers the rule that facts come from code. Requirements 4, 5 and 6 cover the three topic areas.
- **Library docs use the root versions.** The versions in Requirement 6 match the root `package.json` (`ws` 8.23.0, `vite` 8.3.8, `vitest` 5.1.0). No other versions are used.
- **Context7 tool name.** The spec names the Context7 tools as `tool::context7::resolve-library-id` and `tool::context7::query-docs`, the tools in this workspace.
- **Always-on MCP usage doc.** `mcp-usage.md` uses `inclusion: always` so Kiro sees the MCP rules in every session.
- **Realtime rules are not repeated.** `realtime.md` stays the one source for timing and send rules. The controller protocol doc links to it.
- **Phone width target.** The 320 px to 390 px range is a target to verify, not a stated fact. Requirement 5.5 allows the Look_Doc to state it only when the code confirms it.
- **Chrome check.** Checked with Playwright_MCP at `localhost:5173/ghost-run/phone/`. At 320 px (viewport 320 x 640) and at 390 px (viewport 390 x 844), the start screen shows one yellow "Touch to start" button, centred, with its text on one line and about 20 px of space on each side. Both widths show no clipping or overflow. The console has one error at each width: a 404 for `/favicon.ico`, which is not a layout problem. The check does not change the look doc range, which states the 390 px maximum only.
- **Trademark rule.** The steering files use "spirit board" and never trademarked game names, as the product rules require.
