# Design Document: game-picker

## Overview

This design adds the game picker at `/`. The Picker_Page is a small client page under `clients/picker/`. It reads one list of games from `clients/picker/games.ts` and draws one Game_Card per entry, in one column that fits 360 CSS pixels. Live cards are links. Coming-soon cards are plain boxes with no link and no tab stop.

The page takes its colours and font families from the Spirit Board Theme, and it reuses the two font files in `clients/public/fonts/`. The `/` mapping moves from the screen page to the picker in two places: the Dev_Server plugin in `vite.config.ts` and the Prod_Server in `server/static-files.ts`. The screen page stays at `/screen/`, and the phone page stays at `/phone/`.

Main decisions:

- **Shell only.** `clients/` may not import from `games/` except in a game's page entries (`tech.md`, structure rules). So the picker does not import `games/spirit-board/theme.ts`. Its CSS holds copies of the Theme values it uses. A test in `tests/` reads the real Theme and fails if a copy differs.
- **Data, not code, per game.** A game is one entry in `GAMES`. The render function maps over the list and has no per-game branches.
- **No image files.** Each Picture is a short inline SVG string stored in its entry.
- **Same look, no new dependencies.** Plain DOM and CSS, following `tech.md` ("plain DOM first, no UI framework").

## Architecture

```mermaid
flowchart LR
  subgraph Dev["Dev_Server (vite.config.ts)"]
    R1["'/' → '/picker/'"] --> P1["clients/picker/index.html"]
    R1b["'/screen/', '/phone/'"] --> S1["clients/screen, clients/phone"]
  end
  subgraph Prod["Prod_Server (server/static-files.ts)"]
    R2["'/' → '/picker/index.html'"] --> P2["dist/picker/index.html"]
    R2b["'/screen/', '/phone/'"] --> S2["dist/screen, dist/phone"]
  end
  P1 --> M["main.ts"]
  M --> G["games.ts (GAMES)"]
  M --> RP["picker.ts renderPicker()"]
  RP --> C["picker.css (Theme copies)"]
  C -. "url('/fonts/…')" .-> F["clients/public/fonts/"]
```

### Page entry and root mapping

- `clients/picker/index.html` is the page. It has a viewport meta tag, an empty `<div id="app">`, and a link to `picker.css` and `main.ts`.
- `vite.config.ts`: the plugin is renamed `picker-at-root`. It rewrites `/` and `/?…` to `/picker/` and `/picker/?…`. `build.rollupOptions.input` (the `rolldownOptions.input` block in this repo) gets a `picker` entry, so the build writes `dist/picker/index.html`.
- `server/static-files.ts`: the `/` case in `handle` maps to `/picker/index.html` (it was `/screen/index.html`). Nothing else changes. `/screen/` and `/phone/` still resolve to their `index.html` through the existing trailing-slash rule.
- Both mappings use the same directory name from one constant in `server/root-path.ts` (`PICKER_DIR = "/picker/"`), so the dev and prod paths cannot drift apart.

## Components and Interfaces

### games.ts

```ts
export type GameStatus = "live" | "coming-soon";

export type GameEntry = {
  id: string;
  name: string;
  line: string;
  picture: string; // inline SVG markup, written in this file
  status: GameStatus;
  href?: string; // only for "live"
};

export const GAMES: readonly GameEntry[] = [
  { id: "spirit-board", name: "Spirit Board", line: "Spell the word together", picture: "<svg …/>", status: "live", href: "/spirit-board/" },
  { id: "ghost-run", name: "Ghost Run", line: "Jump together, escape the Shroud", picture: "<svg …/>", status: "coming-soon" },
];
```

Rules:

- Plain array of plain objects. No enums (`tech.md`).
- A `coming-soon` entry has no `href`.
- Adding a game means adding one object to `GAMES`.

### picker.ts

`renderPicker(doc: Document, root: HTMLElement, games: readonly GameEntry[]): void`

- Writes the title `SÉANCE KIT` as the first child of `root`, then one card per entry in order.
- Live card: an `<a class="card card-live" href={href}>`. The link is the whole card.
- Coming-soon card: a `<div class="card card-soon" aria-disabled="true">`. It has no `href`, no `tabindex`, and no link inside. It shows the text `Coming soon`.
- Each card holds: the picture (`<span class="picture">`, with the SVG inserted and marked `aria-hidden="true"`), the name as a heading (`<h2>`), the line as a paragraph, and the status label for coming-soon cards.
- Text is set with `textContent`. Only the picture is inserted as markup, and it comes from `GAMES`, not from a user.

### main.ts

Calls `renderPicker(document, document.getElementById("app"), GAMES)`. It holds no other logic.

### picker.css

- Imports nothing. It defines `@font-face` for `"IM Fell English"` (from `/fonts/IMFeENrm28P.ttf`) and `"IM Fell English SC"` (from `/fonts/IMFeENsc28P.ttf`), both with `font-display: swap`. Fallbacks: `Palatino, Georgia, serif`.
- Colour custom properties on `:root`, copied from `THEME.colours`:

| Property | Value | Use |
|---|---|---|
| `--room` | `#07060a` | page background |
| `--cream` | `#eadfc4` | body text, line text |
| `--gold` | `#d9b86a` | title |
| `--gold-bright` | `#f2d58a` | focus outline |
| `--brass` | `#a8833f` | card border |
| `--wood` | `#2a1a10` | card fill |
| `--muted` | `#9a8f7c` | "Coming soon" label |

- Layout: `body` has `margin: 0` and `background: var(--room)`. `#app` is a column with `max-width: 360px`, `width: 100%`, `padding: 16px`, `box-sizing: border-box`, centred. Cards are `display: flex`, `width: 100%`, `min-width: 0`, `gap: 12px`, `padding: 12px`, `border: 1px solid var(--brass)`, with `overflow-wrap: anywhere` on text. The picture is a fixed 56 × 56 px box.
- Title: caps face, gold, `font-size: 28px`, `letter-spacing: 0.08em`.
- Focus: live cards get `outline: 2px solid var(--gold-bright)` on `:focus-visible`. Coming-soon cards have no focus style because they are not focusable.
- Coming-soon cards use `--muted` for the label and `--cream` for the name. They are not dimmed with `opacity`, so the text keeps its contrast.

### Pictures

Each Picture is an inline SVG with `viewBox="0 0 64 64"`, `fill="none"`, `stroke` in `#d9b86a` or `#a8833f`, and no `<image>`, `<img>` or external reference.

- Spirit Board: a round dial with a triangle pointer and three ticks.
- Ghost Run: a ghost outline with two eyes.

Each SVG stays under about 600 characters.

## Data Models

Only `GameEntry` and `GameStatus` above. There is no stored state: the picker reads `GAMES` once when the page loads.

## Correctness Properties

### Property 1: One card for each game

**Validates: Requirements 2.1, 2.2, 2.3**

The Picker_Page shows exactly one Game_Card for each Game_Entry in the Game_List, in the order of the list. A new entry gets a card with no other code change.
### Property 2: Live cards open their game

**Validates: Requirements 3.1, 3.2**

A tap on the Game_Card of a live Game_Entry opens the href of that entry. The Spirit Board href is `/spirit-board/`.
### Property 3: Coming-soon cards do nothing

**Validates: Requirements 4.1, 4.2, 4.3**

A Game_Card with the status `coming-soon` shows the Coming_Soon_Label. It has no link, so a tap opens no page. It is not in the keyboard tab order.
### Property 4: Pictures load no files

**Validates: Requirements 5.3**

Every Picture is inline SVG or CSS in code. No image file is loaded for a Picture.
### Property 5: Fits phone width

**Validates: Requirements 5.4**

The Game_Cards sit in one column that fits within Phone_Width. The page has no horizontal scrolling.
### Property 6: Old pages keep working

**Validates: Requirements 5.6**

The Dev_Server and the Prod_Server serve the Screen_Page at `/screen/` and the Phone_Page at `/phone/`, as they do today.

## Error Handling

- **Font files missing or failing to load:** `font-display: swap` shows the fallback serif, and the text stays visible.
- **Unknown `status` value:** the TypeScript type rejects it at build time. The render function treats any status other than `"live"` as coming-soon, so a bad value never gives a link.
- **Live entry without `href`:** the render function draws it as coming-soon, so a live card never links to nothing. A test covers this.
- **Unknown path:** the Prod_Server keeps its existing 404 response.

## Testing Strategy

Property-based testing does not apply here. The picker is UI rendering and a static list, and the server change is a single path mapping. The tests are examples and file checks, using Vitest like the other client and server tests.

- `clients/picker/games.test.ts` (examples): `GAMES` has the Spirit Board entry (name, line, status `live`, href `/spirit-board/`) followed by the Ghost Run entry (name, line, status `coming-soon`, no href). Each entry has a non-empty `picture` that starts with `<svg`.
- `clients/picker/picker.test.ts` (examples):
  - Renders the title `SÉANCE KIT` and one card per entry, in order.
  - A live card is an `<a>` with the right `href`.
  - A coming-soon card has the text `Coming soon`, no `<a>`, no `href`, and no `tabindex`.
  - A live entry without `href` renders as coming-soon.
  - Adding a fourth entry to a test array renders a fourth card (Requirement 2.3).
- `tests/picker-look.test.ts` (example): every colour copy in `picker.css` equals the same key in `THEME.colours` from `games/spirit-board/theme.ts`. The test reads the real files, so a changed Theme value fails the test.
- `server/static-files.test.ts` (examples, extends the existing file): `/` serves `dist/picker/index.html`, and `/screen/` and `/phone/` still serve their pages. The existing `/` test changes its fixture from `screen/index.html` to `picker/index.html`.
- Dev_Server (manual check): `/` opens the picker, `/?x=1` keeps its query, `/screen/` and `/phone/` open their pages, and `/spirit-board/` still works.
- Narrow width (manual check): at 360 CSS px wide, the page has no horizontal scroll, and both card types fit in one column.
