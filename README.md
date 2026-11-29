# Séance Kit

Séance Kit — phones become controllers for spooky party games. Built with Kiro for Kiroween 2026.

Jump scare image made with an AI image tool

## Kiro MCP tools

- `ghost_run_simulate` runs a Simulation of Ghost Run rounds for a given team size and skill level.
- `ghost_run_balance_report` runs a fixed balance table: 1 to 4 ghosts at three skill levels.
- `get_game_settings` lists the numeric game Settings and any overrides.
- `set_game_setting` changes one whitelisted balance Setting until the server restarts.

Kiro starts the server from `.kiro/settings/mcp.json` (server `seance-kit`, next to the pinned Playwright MCP). It needs Node 25. Run `kiro-cli mcp list` in the repo to check both servers show. The tools write no files; `set_game_setting` only changes numbers inside the running server.

## Kiro agents

- `look-checker` opens a game page at 320 px and 390 px and writes a look report to `.kiro/reports/`.
- `reviewer` checks one spec task's uncommitted diff against the task text and the spec requirements, and gives its findings in chat only.

The two agents are project agents in `.kiro/agents/`. Run `kiro-cli agent list` in the repo to see them.

## Steering

- `controller-protocol.md`: The message types, the message flow between Screen, server and Phones, and the life cycle of a Room.
- `look-and-motion.md`: The flash limits, where colours and motion values come from, and the phone layout rules for the games.
- `mcp-usage.md`: The MCP servers Kiro uses in this repo and the rules for calling them.
- `lib-vite.md`: How this repo configures Vite, including its build inputs, dev server and WebSocket proxy.
- `lib-ws.md`: How the server uses the `ws` package, which APIs it calls, and the rules for sockets and payload size.
- `lib-vitest.md`: How this repo configures Vitest, which test APIs it uses, and how tests are run.

## Build your own game

Send one command in the Kiro chat to start a new game. Use a new id in place of `my-game`, and a short theme of up to 15 words:

```text
/new-game my-game haunted lighthouse keepers at midnight
```

Running the Checklist does not change the spirit board game or the Ghost Run game.

1. Send the command above. The id must be kebab-case, start with a letter, and be at most 40 characters.
2. Kiro stops and changes no file if `games/my-game/` or `.kiro/specs/my-game/` already exists.
3. Kiro creates `games/my-game/` from the layout of `games/ghost-run/` and writes its own `theme.ts`.
4. Kiro runs `bash .kiro/hooks/new-game-check.sh my-game` and fixes each FAIL line, with at most 3 rounds of fixes.
5. Kiro registers the game where Ghost Run is registered, with picker status `coming-soon`.
6. Kiro creates the three spec stubs in `.kiro/specs/my-game/`.
7. Review the uncommitted changes, then write the game's requirements, design and tasks with the spec workflow.
8. Build the game's rules, screens and phone views, and commit when you are ready.

## Run a whole spec from the Kiro CLI

Start a Kiro CLI chat in the repo and send this command, with the name of your spec in place of `my-game`:

```text
/run-spec my-game
```

The Orchestrator runs each open task of the spec, one at a time, in file order. Each task runs in its own new Kiro session, so the Orchestrator's own chat stays short. When a task ends, the Orchestrator marks it done and reports the result, and it stops at the first problem it cannot resolve.
