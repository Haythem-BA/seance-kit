<p align="center">
  <img src="docs/readme/banner.png" alt="Séance Kit" width="100%">
</p>

<p align="center">
  <a href="https://seance-kit.fly.dev/"><img src="https://img.shields.io/badge/Play%20now-seance--kit.fly.dev-brightgreen" alt="Play now"></a>
  <a href="https://kiro.dev"><img src="https://img.shields.io/badge/Built%20with-Kiro-blueviolet" alt="Built with Kiro"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-AGPL--3.0-blue" alt="License AGPL-3.0"></a>
</p>

# Séance Kit

An open-source kit for apps powered by motion and feedback. Tilt, flick, shake, point and drag your phone to drive one big screen, and the phone answers back with a buzz, a flash and a whisper. Games or tools: no app, no sign-in, scan the QR code and you are in. Built with [Kiro](https://kiro.dev) for Kiroween 2026.

**Play now:** https://seance-kit.fly.dev/ — open it on a laptop or TV, then scan the code with your phone. Playing alone? In Spirit Board, fake players (Phantoms) fill the empty roles; Ghost Run and Haunted Canvas work with one phone.

<p align="center">
  <img src="docs/readme/hero.gif" alt="Two phones tilting together to move the Spirit Board pointer" width="420">
</p>

## What is in the kit

- **Gestures, not sensor numbers:** tilt, flick, shake, point, drag and tap arrive as clean events (`kit/inputs/`).
- **Rooms and sync:** room codes, joining, reconnecting and the lobby (`kit/lobby/`, `kit/sync/`, `server/`).
- **The phone answers back:** buzz, screen flash and sounds, kept under the flash limit (`kit/outputs/`).
- **Shared look and Phantoms:** colour maths and the shared phone CSS (`kit/look/`), and fake players (`kit/phantoms/`).

<img src="docs/readme/how-it-works.png" alt="How it works" width="100%">

Games built on it (in `games/`):

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/readme/spirit-board.gif" alt="Spirit Board" width="100%"><br>
      <b>Spirit Board</b><br>
      The pointer only moves where everyone moves together. Spell the ghost's name before the candle dies.
    </td>
    <td align="center" width="33%">
      <img src="docs/readme/haunted-canvas.gif" alt="Haunted Canvas" width="100%"><br>
      <b>Haunted Canvas</b><br>
      Your phone is a brush. Vote on a picture, then paint it together.
    </td>
    <td align="center" width="33%">
      <img src="docs/readme/ghost-run.gif" alt="Ghost Run" width="100%"><br>
      <b>Ghost Run</b><br>
      Flick to jump the gravestones before the Shroud catches up.
    </td>
  </tr>
</table>

## Run it locally

Needs Node 25.

```bash
npm install
npm run dev:server   # game server on port 3000
npm run dev          # Vite on http://localhost:5173
```

Open `http://localhost:5173/` and pick a game. Phones must reach your computer. `vite.config.ts` sets `host: true`, so Vite listens on the local network: a phone on the same Wi-Fi can open `http://<your-computer-IP>:5173/`. The phone's WebSocket goes through Vite's `/ws` proxy to the game server on port 3000. Vite serves plain HTTP, and it has no HTTPS setting. On iPhone, motion needs HTTPS and a "Touch to start" tap, so use a cloudflared tunnel instead. `vite.config.ts` allows `.trycloudflare.com` hosts.

```bash
npm test             # Vitest
npm run typecheck    # tsc
```

## Build your own game

Send one command in the Kiro chat. Use a new kebab-case id and a short theme (up to 15 words):

```text
/new-game my-game haunted lighthouse keepers at midnight
```

Kiro then:
1. Stops and changes nothing if `games/my-game/` or `.kiro/specs/my-game/` already exists.
2. Creates `games/my-game/` from the layout of `games/ghost-run/`, with its own `theme.ts`.
3. Runs `bash .kiro/hooks/new-game-check.sh my-game` and fixes each FAIL line (at most 3 rounds).
4. Registers the game everywhere Ghost Run is registered, with the picker entry as `coming-soon`.
5. Creates spec stubs in `.kiro/specs/my-game/`. It never commits.

Then review the changes, write the game's requirements, design and tasks with the Kiro spec workflow, and let Kiro build it. The other games are not changed.

## How Kiro was used

<img src="docs/readme/kiro-flow.png" alt="How Kiro builds a game" width="100%">

- **Specs (`.kiro/specs/`):** one small spec per concern, 36 in all. Each has requirements, design and tasks.
- **Steering (`.kiro/steering/`):** the shared rules every game follows.
  - `controller-protocol.md`: messages between screen, server and phones, and the room life cycle.
  - `look-and-motion.md`: the flash limit (no more than 3 flashes in one second), colours, motion values, phone layout.
  - `realtime.md`, `structure.md`, `tech.md`, `product.md`: sync, folders, stack, product rules.
  - `mcp-usage.md`: which MCP servers to use and when. Kiro must run the simulation before it gives any balance number.
  - `lib-vite.md`, `lib-ws.md`, `lib-vitest.md`: library notes.
  - Manual commands: `/run-task-groups` (runs the named task groups one by one, each in a fresh sub-agent), `/review-task-group`, `/new-game`.
- **Hooks (`.kiro/hooks/`):**
  - `auto-commit`: after each spec task, runs `check.sh`, then commits and pushes. If a check fails, nothing is committed.
  - `trademark-guard`: blocks trademarked names in files.
  - `new-game-check`: checks that a new game is complete.
- **MCP (`.kiro/settings/mcp.json`):** our own `seance-kit` server plus Playwright and Context7. Run `kiro-cli mcp list` to check.
  - `ghost_run_simulate`: simulates Ghost Run rounds for a team size and skill level.
  - `ghost_run_balance_report`: a fixed balance table, 1 to 4 ghosts at three skill levels.
  - `get_game_settings` / `set_game_setting`: read and change one balance setting until the server restarts. The tools write no files.
- **Agents (`.kiro/agents/`):** `look-checker` opens a game at 320 px and 390 px and writes a look report to `.kiro/reports/`; `reviewer` checks a task's uncommitted diff against its spec. Run `kiro-cli agent list` to see them.

## Credits

The jump scare image and some art were made with AI tools.

## License

[AGPL-3.0](LICENSE)
