---
inclusion: always
---

# Structure

Proposed layout. One `package.json` at the repo root.

```
server/              Node server: serves the clients, rooms, message relay
kit/                 the reusable kit, shared by server, screen and phone
  lobby/             rooms, joining by QR code, player list, handing out roles
  sync/              message types, fixed-rate send loop, delay measurement
  inputs/            phone inputs: tilt, shake, tap, vote
  outputs/           phone outputs: sound, screen flash, tap haptics
  look/              colour maths (contrast, luminance, red measure) and the shared
                     phone CSS (phone-kit.ts); imports nothing
  phantoms/          fake phones for solo mode and tests
  game-spec/         the game spec format and the checker for it
clients/
  screen/            Vite app for the big screen; loads a game
  phone/             Vite app for the phone; loads a game's phone part
  spirit-board/      HTML pages for the Spirit Board screen and phone; they load
                     the start scripts clients/screen/spirit-board.ts and
                     clients/phone/spirit-board.ts, which import
                     games/spirit-board/screen.ts and phone.ts
games/
  spirit-board/      one folder per game
    game.yaml        the game's spec file
    screen.ts        runs the rules and draws the big screen
    phone.ts         what each role's phone shows and sends
    constants.ts     tunable numbers; theme.ts colours and fonts
    rules/           pure functions: game state and win/lose logic (rules.ts)
    host/            Round_Host, Phantom_Bot, seats
    screen/          screen frame, layout, views; draw/ holds the canvas drawing
    phone/           phone views and parts
    look/            look, fonts, motion, flash guard
  ghost-run/         same shape as spirit-board/
tests/               tests that play whole games with Phantoms
tools/mcp/           MCP server for the Kiro Tools
spike/               throwaway; will be deleted
```

## Where game state runs

- Game state runs on the **screen**, like party games where phones are controllers. The screen is the host.
- The server only handles rooms and relays messages, including messages
  addressed to one phone (secret roles, clues).
- Each game's `rules.ts` is pure functions: no DOM, no network, no timers.
  Pass in time and random numbers as arguments. This lets tests and Phantoms
  play a full game in Node without a browser.

## Rules

- **One game = one folder in `games/` + one spec file in it.** Everything
  specific to a game lives in its folder.
- Games import from `kit/`. `kit/` never imports from `games/`.
- Games never import from each other. Shared code moves into `kit/`.
- `clients/` holds only the shell (connect, start tap, load a game). No game
  rules in `clients/`.
- `clients/` imports from `games/` only in a game's two page entries, which
  import that game's `screen.ts` and `phone.ts` and pass the shell parts in
  as arguments. `games/` never imports from `clients/`.
- Phantoms connect and send messages exactly like real phones, so the server
  and the games cannot tell them apart.
- Nothing outside `spike/` imports from `spike/`.

## Naming

- Folders and files: kebab-case (`spirit-board/`, `send-loop.ts`).
- Game folder name = game id (`spirit-board`, `ghost-run`).
- Types and classes: PascalCase. Functions and variables: camelCase.
- Message `type` values: kebab-case strings (`"tilt"`, `"buzz-all"`).
- Do not name game spec files `*.spec.ts`: Vitest treats those as tests.

## Tests

- Unit tests sit next to the code they test: `send-loop.ts` and
  `send-loop.test.ts`.
- Tests that play a full game with Phantoms go in `tests/`.
- Run with `vitest --run` (no watch mode in automation).

## Open decisions

- Game spec file format details and the checker. Spirit Board uses
  `game.yaml`; decide the rest in the game-spec spec.
