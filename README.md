# Séance Kit

Séance Kit — phones become controllers for spooky party games. Built with Kiro for Kiroween 2026.

Jump scare image made with an AI image tool

## Kiro MCP tools

- `ghost_run_simulate` runs a Simulation of Ghost Run rounds for a given team size and skill level.
- `ghost_run_balance_report` runs a fixed balance table: 1 to 4 ghosts at three skill levels.
- `get_game_settings` lists the numeric game Settings and any overrides.
- `set_game_setting` changes one whitelisted balance Setting until the server restarts.

Kiro starts the server from `.kiro/settings/mcp.json` (server `seance-kit`, next to the pinned Playwright MCP). It needs Node 25. Run `kiro-cli mcp list` in the repo to check both servers show. The tools write no files; `set_game_setting` only changes numbers inside the running server.

## Steering

- `controller-protocol.md`: The message types, the message flow between Screen, server and Phones, and the life cycle of a Room.
- `look-and-motion.md`: The flash limits, where colours and motion values come from, and the phone layout rules for the games.
- `mcp-usage.md`: The MCP servers Kiro uses in this repo and the rules for calling them.
- `lib-vite.md`: How this repo configures Vite, including its build inputs, dev server and WebSocket proxy.
- `lib-ws.md`: How the server uses the `ws` package, which APIs it calls, and the rules for sockets and payload size.
- `lib-vitest.md`: How this repo configures Vitest, which test APIs it uses, and how tests are run.
