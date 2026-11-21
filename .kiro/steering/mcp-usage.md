---
inclusion: always
---

# MCP usage

This file lists the MCP servers that Kiro uses in this repo and the rules for calling them. The servers are set in `.kiro/settings/mcp.json`.

## Servers

- `context7` runs `@upstash/context7-mcp@4.5.1` through `npx`.
- `seance-kit` runs `node tools/mcp/server.ts`. Its entry in `.kiro/settings/mcp.json` has no `cwd` key.
- `playwright` runs `@playwright/mcp@0.0.86` through `npx`.

## seance-kit tools

The server registers four tools (`tools/mcp/server.ts`):

- `ghost_run_simulate` runs Ghost Run Rounds for a team size and skill.
- `ghost_run_balance_report` runs a fixed balance table.
- `get_game_settings` lists the numeric Ghost Run settings and any overrides. It also lists the Spirit Board settings as read-only.
- `set_game_setting` changes one of the seventeen balance settings (the gap values have one per ghost count, e.g. START_GAP_M_1 to START_GAP_M_4).

Before Kiro states any balance number, it calls `ghost_run_simulate` or `ghost_run_balance_report`. Kiro does not give a balance number from memory.

The settings tools change values in memory only. A change resets when the server restarts. No tool writes a file. The server needs Node 25 (`README.md`, "Kiro MCP tools").

## Library APIs

Before Kiro uses a library API that it is not sure of, it calls `tool::context7::query-docs` for that library. If it does not have the library ID, it calls `tool::context7::resolve-library-id` first.

## Browser checks

On pages at `localhost:5173`, Kiro uses `tool::playwright::browser_take_screenshot` to take screenshots and `tool::playwright::browser_console_messages` to read console output.

The user starts the dev server. Kiro does not start it.
